"""Prepare the pinned upstream runtime locally; no game files are packaged."""
import argparse
import hashlib
import json
import pathlib
import tarfile

SHA256 = '2fed63e255240331a2fe1506bb2b05a3e6a658d0d8da1e83989d3a188462595e'
HOOK = "  // The desktop: one canvas, the scene compositor's."
SPAWN = "const proc = sys.spawn(argv, { env, cwd: nt.cwd ?? '/' });"
SYSTEM = "const sys = new System({ arch: 'x86', debug: { ...(opts.debug ?? {}) } });"
FETCH_EMIT = "if (p.phase === 'ready') emit();"

def patch(source):
    if source.count(HOOK) != 1 or source.count(SPAWN) != 1 or source.count(SYSTEM) != 1 or source.count(FETCH_EMIT) != 1:
        raise ValueError('Pinned loader does not match integration anchors')
    disk = 'new OPFSFilesystem(sys, { name: where.name, wait: true })'
    if source.count(disk) != 1:
        raise ValueError('Pinned OPFS integration changed')
    source = source.replace(disk, 'new OPFSFilesystem(sys, { name: where.name, cache: 16, wait: true })')
    fallback = 'new MemoryFilesystem(sys)'
    if source.count(fallback) != 1:
        raise ValueError('Unexpected filesystem selection')
    source = source.replace(fallback, "(where?.kind === 'paged' ? pagedDisk(Object.getPrototypeOf(MemoryFilesystem), sys) : new MemoryFilesystem(sys))")
    source = "import { pagedDisk } from '../../paged-disk.mjs?v=12';\n" + source
    lazy = "fs.setLazySource(new URL('./lazy-source.mjs', import.meta.url), {"
    data = 'data: { base: at(params.lazy'
    if source.count(lazy) != 1 or source.count(data) != 1:
        raise ValueError('Pinned lazy source changed')
    source = source.replace(lazy, "fs.setLazySource(new URL('../../local-source.mjs?v=18', import.meta.url), {")
    source = source.replace(data, 'data: { local: opts.nexusFiles ? Object.values(opts.nexusFiles) : [], base: at(params.lazy')
    start = source.index('  const zstd = (async () => {')
    end = source.index('  /** A site file', start)
    source = source[:start] + r"""  let decoder, nextId=0;
  const pending=new Map();
  function releaseDecoder(){
    decoder?.terminate();
    decoder=null;
  }
  function decodeBoot(bytes,size){
    if(!decoder){
      decoder=new Worker(new URL('../../boot-decode.mjs?v=18',import.meta.url),{type:'module'});
      decoder.onmessage=({data:{id,out,error}})=>{
        const request=pending.get(id);
        pending.delete(id);
        if(error)request.reject(Error(error));
        else request.resolve(out);
      };
      decoder.onerror=e=>{
        for(const request of pending.values())request.reject(Error(e.message||'Falha ao decodificar o runtime'));
        pending.clear();
        releaseDecoder();
      };
    }
    return new Promise((resolve,reject)=>{
      const id=++nextId;
      pending.set(id,{resolve,reject});
      decoder.postMessage({id,bytes,size},[bytes.buffer]);
    });
  }
""" + source[end:]
    source = source.replace('const out = (await zstd).decode(all, e.size);', 'parts.length=0; const out = await decodeBoot(all, e.size);')
    source = source.replace('await Promise.all([one(), one(), one(), one()]);','await Promise.all([one(), one()]);')
    source = source.replace('const tar = await bytes(tarPath);','let tar = await bytes(tarPath);')
    source = source.replace(SYSTEM, "const sys = new System({ arch: 'x86', mem64: !!opts.nexusFiles, debug: { ...(opts.debug ?? {}) } });")
    source = source.replace(FETCH_EMIT, "if (p.phase === 'boot' || p.phase === 'ready') emit();")
    source = source.replace(HOOK, r"""  releaseDecoder();
  tar=null;
  let nexusCwd;
  if (opts.nexusFiles) {
    const prefix = envObject(nt.env).WINEPREFIX;
    if (typeof prefix !== 'string' || !prefix.startsWith('/') || prefix.includes('..'))
      throw new Error('Wine prefix not available in launch manifest');
    nexusCwd = (prefix.endsWith('/') ? prefix.slice(0, -1) : prefix) + '/drive_c/Nexus/game';
    const local = Object.create(null);
    const deferred = [];
    let index = 0, saved = 0;
    for (const [path, blob] of Object.entries(opts.nexusFiles)) {
      if (!(blob instanceof Blob) || path.split('/').some(s => !s || s === '.' || s === '..' || s.includes(String.fromCharCode(92)) || s.includes(':')))
        throw new Error('Invalid guest game path');
      const guest = nexusCwd + '/' + path;
      if (params.lazy && blob.size >= 262144 && !/\.exe$/i.test(path) && /_Data\/|\.dll$/i.test(path)) {
        deferred.push([guest, blob.size, 'nexus-local:' + index, 0o644]);
        saved += blob.size;
      } else local[guest] = blob;
      index++;
    }
    if (!Object.hasOwn(opts.nexusFiles, opts.nexusEntry)) throw new Error('Missing guest executable');
    fs.addFiles(local);
    if (deferred.length) {
      fs.addTar(null, { lazy: deferred });
      opts.onLog?.('[NEXUS] Leitura local sob demanda: ' + deferred.length + ' arquivos, ' + Math.round(saved / 1048576) + ' MiB.');
    }
  }
""" + HOOK)
    return source.replace(SPAWN, "const proc = sys.spawn(argv, { env, cwd: nexusCwd ?? nt.cwd ?? '/' });")

def assemble(archive, dest):
    with archive.open('rb') as f:
        if hashlib.file_digest(f, 'sha256').hexdigest() != SHA256:
            raise ValueError('Upstream release SHA-256 mismatch')
    if dest.exists():
        raise ValueError('Output must be a new directory')
    with tarfile.open(archive, 'r:') as tf:
        members = tf.getmembers()
        manifests = [pathlib.PurePosixPath(m.name) for m in members if m.isfile() and m.name.endswith('site/windemo.mjs')]
        if len(manifests) != 1:
            raise ValueError('Ambiguous upstream archive layout')
        root = manifests[0].parent.parent
        dest.mkdir(parents=True)
        for m in members:
            p = pathlib.PurePosixPath(m.name)
            if p.is_absolute() or '..' in p.parts or '\\' in m.name or ':' in m.name:
                raise ValueError('Unsafe archive path')
            if not p.is_relative_to(root):
                continue
            rel = p.relative_to(root)
            if not rel.parts:
                continue
            # Keep all runtime support directories including lazily-loaded data.
            if rel.parts[0] not in {'site','rt','vendor','project','pack.json','credits.html','credits','LICENSE','LICENSES','COPYING','NOTICE','licenses','_headers'}:
                continue
            if m.isdir():
                continue
            if not m.isfile():
                raise ValueError('Unexpected non-regular runtime entry: '+m.name)
            out = dest.joinpath(*rel.parts)
            out.parent.mkdir(parents=True, exist_ok=True)
            with tf.extractfile(m) as src, out.open('xb') as dst:
                while chunk := src.read(1024*1024):
                    dst.write(chunk)
    loader = dest / 'site/windemo.mjs'
    manifest = json.loads((dest / 'project/build/web/nt.json').read_text(encoding='utf-8'))
    if not any(e.startswith('WINEPREFIX=/') for e in manifest.get('env', [])):
        raise ValueError('Wine prefix missing from upstream manifest')
    for path in ('rt/index.mjs','rt/fs.mjs','rt/windows-compositor.mjs','rt/gl.mjs','pack.json','vendor/zstddec-stream.mjs'):
        if not (dest / path).is_file():
            raise ValueError('Missing runtime dependency: '+path)
    lazy = dest / 'site/lazy-source.mjs'
    src = lazy.read_text(encoding='utf-8')
    for name, old in [('DECODED_BUDGET',64), ('PACKED_BUDGET',96)]:
        anchor = f'const {name} = {old} << 20;'
        if src.count(anchor) != 1:
            raise ValueError('Unexpected cache budget: ' + name)
        src = src.replace(anchor, f'const {name} = 16 << 20;')
    lazy.write_text(src, encoding='utf-8')
    loader.write_text(patch(loader.read_text(encoding='utf-8')), encoding='utf-8')
    (dest / 'nexus-runtime.json').write_text(json.dumps({'nexusDirect':True,'upstream':'site-2026-11-23','sha256':SHA256}),encoding='utf-8')

if __name__ == '__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('archive', type=pathlib.Path)
    parser.add_argument('output', type=pathlib.Path)
    args=parser.parse_args()
    assemble(args.archive,args.output)

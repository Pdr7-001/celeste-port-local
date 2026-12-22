// Fallback for browsers without OPFS. Keep guest blocks outside kernel Wasm.
// The runtime serializes these operations. Missing pages read as zero.
const pageSize=65536;
export function pagedDisk(Filesystem,sys){
 return new class extends Filesystem{
  #pages=new Map();
  #length=0;
  async size(){return this.#length;}
  async flush(){}
  async truncate(length){
   if(!Number.isSafeInteger(length)||length<0)throw RangeError('Invalid disk length');
   if(length<this.#length){
    const stop=Math.ceil(length/pageSize);
    for(const key of this.#pages.keys())if(key>=stop)this.#pages.delete(key);
    if(length%pageSize)this.#pages.get(stop-1)?.fill(0,length%pageSize);
   }
   this.#length=length;
  }
  async read(offset,length){
   checkRange(offset,length);
   const result=new Uint8Array(Math.max(0,Math.min(length,this.#length-offset)));
   for(let i=0;i<result.length;){
    const pos=offset+i,start=pos%pageSize,n=Math.min(pageSize-start,result.length-i);
    const page=this.#pages.get(Math.floor(pos/pageSize));
    if(page)result.set(page.subarray(start,start+n),i);
    i+=n;
   }
   return result;
  }
  async write(offset,bytes){
   checkRange(offset,bytes.length);
   for(let i=0;i<bytes.length;){
    const pos=offset+i,key=Math.floor(pos/pageSize),start=pos%pageSize,n=Math.min(pageSize-start,bytes.length-i);
    let page=this.#pages.get(key);
    if(!page){page=new Uint8Array(pageSize);this.#pages.set(key,page);}
    page.set(bytes.subarray(i,i+n),start);
    i+=n;
   }
   this.#length=Math.max(this.#length,offset+bytes.length);
  }
 }(sys,{cache:64});
}
function checkRange(offset,length){
 if(!Number.isSafeInteger(offset)||offset<0||!Number.isSafeInteger(length)||length<0||!Number.isSafeInteger(offset+length))throw RangeError('Invalid disk range');
}

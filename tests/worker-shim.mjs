// Exercise the same module worker and WASM as the browser using Node's worker API.
import {parentPort,workerData} from 'node:worker_threads';
import {readFile} from 'node:fs/promises';
globalThis.self=globalThis;
globalThis.importScripts=()=>{};
globalThis.location={href:workerData};
globalThis.postMessage=data=>parentPort.postMessage(data);
const fetchOriginal=globalThis.fetch;
globalThis.fetch=async (url,...args)=>String(url).startsWith('file:')?new Response(await readFile(new URL(url))):fetchOriginal(url,...args);
await import(workerData);
parentPort.on('message',data=>globalThis.onmessage({data}));

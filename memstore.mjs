class Mem { constructor(){this.m=new Map();this.n=0}
 async getWithMetadata(k,o){const r=this.m.get(k);if(!r)return null;return{data:o&&o.type==="json"?JSON.parse(r.v):o&&o.type==="arrayBuffer"?r.v:r.v,etag:r.etag,metadata:r.md||{}}}
 async get(k,o){const r=this.m.get(k);return r?(o&&o.type==="json"?JSON.parse(r.v):r.v):null}
 _put(k,v,opt,md){const cur=this.m.get(k);if(opt&&opt.onlyIfNew&&cur)return{modified:false};if(opt&&opt.onlyIfMatch&&(!cur||cur.etag!==opt.onlyIfMatch))return{modified:false};const etag="e"+(++this.n);this.m.set(k,{v,etag,md});return{modified:true,etag}}
 async setJSON(k,d,o){return this._put(k,JSON.stringify(d),o)}
 async set(k,v,o){return this._put(k,v,null,o&&o.metadata)}
 async delete(k){this.m.delete(k)} }
export default ()=>new Mem();

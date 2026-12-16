import{A as e,O as t,ct as n,k as r,lt as i,ut as a}from"./index-DWbgishQ.js";var o=a(n(((e,t)=>{var n;(function(r){typeof e==`object`&&t!==void 0?t.exports=r():typeof n==`function`&&n.amd?n([],r):(typeof window<`u`?window:typeof global<`u`?global:typeof self<`u`?self:this).JSZip=r()})(function(){return function e(t,n,r){function a(s,c){if(!n[s]){if(!t[s]){var l=typeof i==`function`&&i;if(!c&&l)return l(s,!0);if(o)return o(s,!0);var u=Error(`Cannot find module '`+s+`'`);throw u.code=`MODULE_NOT_FOUND`,u}var d=n[s]={exports:{}};t[s][0].call(d.exports,function(e){return a(t[s][1][e]||e)},d,d.exports,e,t,n,r)}return n[s].exports}for(var o=typeof i==`function`&&i,s=0;s<r.length;s++)a(r[s]);return a}({1:[function(e,t,n){var r=e(`./utils`),i=e(`./support`),a=`ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=`;n.encode=function(e){for(var t,n,i,o,s,c,l,u=[],d=0,f=e.length,p=f,m=r.getTypeOf(e)!==`string`;d<e.length;)p=f-d,i=m?(t=e[d++],n=d<f?e[d++]:0,d<f?e[d++]:0):(t=e.charCodeAt(d++),n=d<f?e.charCodeAt(d++):0,d<f?e.charCodeAt(d++):0),o=t>>2,s=(3&t)<<4|n>>4,c=1<p?(15&n)<<2|i>>6:64,l=2<p?63&i:64,u.push(a.charAt(o)+a.charAt(s)+a.charAt(c)+a.charAt(l));return u.join(``)},n.decode=function(e){var t,n,r,o,s,c,l=0,u=0,d=`data:`;if(e.substr(0,d.length)===d)throw Error(`Invalid base64 input, it looks like a data url.`);var f,p=3*(e=e.replace(/[^A-Za-z0-9+/=]/g,``)).length/4;if(e.charAt(e.length-1)===a.charAt(64)&&p--,e.charAt(e.length-2)===a.charAt(64)&&p--,p%1!=0)throw Error(`Invalid base64 input, bad content length.`);for(f=i.uint8array?new Uint8Array(0|p):Array(0|p);l<e.length;)t=a.indexOf(e.charAt(l++))<<2|(o=a.indexOf(e.charAt(l++)))>>4,n=(15&o)<<4|(s=a.indexOf(e.charAt(l++)))>>2,r=(3&s)<<6|(c=a.indexOf(e.charAt(l++))),f[u++]=t,s!==64&&(f[u++]=n),c!==64&&(f[u++]=r);return f}},{"./support":30,"./utils":32}],2:[function(e,t,n){var r=e(`./external`),i=e(`./stream/DataWorker`),a=e(`./stream/Crc32Probe`),o=e(`./stream/DataLengthProbe`);function s(e,t,n,r,i){this.compressedSize=e,this.uncompressedSize=t,this.crc32=n,this.compression=r,this.compressedContent=i}s.prototype={getContentWorker:function(){var e=new i(r.Promise.resolve(this.compressedContent)).pipe(this.compression.uncompressWorker()).pipe(new o(`data_length`)),t=this;return e.on(`end`,function(){if(this.streamInfo.data_length!==t.uncompressedSize)throw Error(`Bug : uncompressed data size mismatch`)}),e},getCompressedWorker:function(){return new i(r.Promise.resolve(this.compressedContent)).withStreamInfo(`compressedSize`,this.compressedSize).withStreamInfo(`uncompressedSize`,this.uncompressedSize).withStreamInfo(`crc32`,this.crc32).withStreamInfo(`compression`,this.compression)}},s.createWorkerFrom=function(e,t,n){return e.pipe(new a).pipe(new o(`uncompressedSize`)).pipe(t.compressWorker(n)).pipe(new o(`compressedSize`)).withStreamInfo(`compression`,t)},t.exports=s},{"./external":6,"./stream/Crc32Probe":25,"./stream/DataLengthProbe":26,"./stream/DataWorker":27}],3:[function(e,t,n){var r=e(`./stream/GenericWorker`);n.STORE={magic:`\0\0`,compressWorker:function(){return new r(`STORE compression`)},uncompressWorker:function(){return new r(`STORE decompression`)}},n.DEFLATE=e(`./flate`)},{"./flate":7,"./stream/GenericWorker":28}],4:[function(e,t,n){var r=e(`./utils`),i=function(){for(var e,t=[],n=0;n<256;n++){e=n;for(var r=0;r<8;r++)e=1&e?0xedb88320^e>>>1:e>>>1;t[n]=e}return t}();t.exports=function(e,t){return e!==void 0&&e.length?r.getTypeOf(e)===`string`?function(e,t,n,r){var a=i,o=r+n;e^=-1;for(var s=r;s<o;s++)e=e>>>8^a[255&(e^t.charCodeAt(s))];return-1^e}(0|t,e,e.length,0):function(e,t,n,r){var a=i,o=r+n;e^=-1;for(var s=r;s<o;s++)e=e>>>8^a[255&(e^t[s])];return-1^e}(0|t,e,e.length,0):0}},{"./utils":32}],5:[function(e,t,n){n.base64=!1,n.binary=!1,n.dir=!1,n.createFolders=!0,n.date=null,n.compression=null,n.compressionOptions=null,n.comment=null,n.unixPermissions=null,n.dosPermissions=null},{}],6:[function(e,t,n){var r=null;r=typeof Promise<`u`?Promise:e(`lie`),t.exports={Promise:r}},{lie:37}],7:[function(e,t,n){var r=typeof Uint8Array<`u`&&typeof Uint16Array<`u`&&typeof Uint32Array<`u`,i=e(`pako`),a=e(`./utils`),o=e(`./stream/GenericWorker`),s=r?`uint8array`:`array`;function c(e,t){o.call(this,`FlateWorker/`+e),this._pako=null,this._pakoAction=e,this._pakoOptions=t,this.meta={}}n.magic=`\b\0`,a.inherits(c,o),c.prototype.processChunk=function(e){this.meta=e.meta,this._pako===null&&this._createPako(),this._pako.push(a.transformTo(s,e.data),!1)},c.prototype.flush=function(){o.prototype.flush.call(this),this._pako===null&&this._createPako(),this._pako.push([],!0)},c.prototype.cleanUp=function(){o.prototype.cleanUp.call(this),this._pako=null},c.prototype._createPako=function(){this._pako=new i[this._pakoAction]({raw:!0,level:this._pakoOptions.level||-1});var e=this;this._pako.onData=function(t){e.push({data:t,meta:e.meta})}},n.compressWorker=function(e){return new c(`Deflate`,e)},n.uncompressWorker=function(){return new c(`Inflate`,{})}},{"./stream/GenericWorker":28,"./utils":32,pako:38}],8:[function(e,t,n){function r(e,t){var n,r=``;for(n=0;n<t;n++)r+=String.fromCharCode(255&e),e>>>=8;return r}function i(e,t,n,i,o,u){var d,f,p=e.file,m=e.compression,h=u!==s.utf8encode,g=a.transformTo(`string`,u(p.name)),_=a.transformTo(`string`,s.utf8encode(p.name)),v=p.comment,y=a.transformTo(`string`,u(v)),b=a.transformTo(`string`,s.utf8encode(v)),x=_.length!==p.name.length,S=b.length!==v.length,C=``,w=``,T=``,E=p.dir,D=p.date,O={crc32:0,compressedSize:0,uncompressedSize:0};t&&!n||(O.crc32=e.crc32,O.compressedSize=e.compressedSize,O.uncompressedSize=e.uncompressedSize);var k=0;t&&(k|=8),h||!x&&!S||(k|=2048);var A=0,j=0;E&&(A|=16),o===`UNIX`?(j=798,A|=function(e,t){var n=e;return e||(n=t?16893:33204),(65535&n)<<16}(p.unixPermissions,E)):(j=20,A|=function(e){return 63&(e||0)}(p.dosPermissions)),d=D.getUTCHours(),d<<=6,d|=D.getUTCMinutes(),d<<=5,d|=D.getUTCSeconds()/2,f=D.getUTCFullYear()-1980,f<<=4,f|=D.getUTCMonth()+1,f<<=5,f|=D.getUTCDate(),x&&(w=r(1,1)+r(c(g),4)+_,C+=`up`+r(w.length,2)+w),S&&(T=r(1,1)+r(c(y),4)+b,C+=`uc`+r(T.length,2)+T);var M=``;return M+=`
\0`,M+=r(k,2),M+=m.magic,M+=r(d,2),M+=r(f,2),M+=r(O.crc32,4),M+=r(O.compressedSize,4),M+=r(O.uncompressedSize,4),M+=r(g.length,2),M+=r(C.length,2),{fileRecord:l.LOCAL_FILE_HEADER+M+g+C,dirRecord:l.CENTRAL_FILE_HEADER+r(j,2)+M+r(y.length,2)+`\0\0\0\0`+r(A,4)+r(i,4)+g+C+y}}var a=e(`../utils`),o=e(`../stream/GenericWorker`),s=e(`../utf8`),c=e(`../crc32`),l=e(`../signature`);function u(e,t,n,r){o.call(this,`ZipFileWorker`),this.bytesWritten=0,this.zipComment=t,this.zipPlatform=n,this.encodeFileName=r,this.streamFiles=e,this.accumulate=!1,this.contentBuffer=[],this.dirRecords=[],this.currentSourceOffset=0,this.entriesCount=0,this.currentFile=null,this._sources=[]}a.inherits(u,o),u.prototype.push=function(e){var t=e.meta.percent||0,n=this.entriesCount,r=this._sources.length;this.accumulate?this.contentBuffer.push(e):(this.bytesWritten+=e.data.length,o.prototype.push.call(this,{data:e.data,meta:{currentFile:this.currentFile,percent:n?(t+100*(n-r-1))/n:100}}))},u.prototype.openedSource=function(e){this.currentSourceOffset=this.bytesWritten,this.currentFile=e.file.name;var t=this.streamFiles&&!e.file.dir;if(t){var n=i(e,t,!1,this.currentSourceOffset,this.zipPlatform,this.encodeFileName);this.push({data:n.fileRecord,meta:{percent:0}})}else this.accumulate=!0},u.prototype.closedSource=function(e){this.accumulate=!1;var t=this.streamFiles&&!e.file.dir,n=i(e,t,!0,this.currentSourceOffset,this.zipPlatform,this.encodeFileName);if(this.dirRecords.push(n.dirRecord),t)this.push({data:function(e){return l.DATA_DESCRIPTOR+r(e.crc32,4)+r(e.compressedSize,4)+r(e.uncompressedSize,4)}(e),meta:{percent:100}});else for(this.push({data:n.fileRecord,meta:{percent:0}});this.contentBuffer.length;)this.push(this.contentBuffer.shift());this.currentFile=null},u.prototype.flush=function(){for(var e=this.bytesWritten,t=0;t<this.dirRecords.length;t++)this.push({data:this.dirRecords[t],meta:{percent:100}});var n=this.bytesWritten-e,i=function(e,t,n,i,o){var s=a.transformTo(`string`,o(i));return l.CENTRAL_DIRECTORY_END+`\0\0\0\0`+r(e,2)+r(e,2)+r(t,4)+r(n,4)+r(s.length,2)+s}(this.dirRecords.length,n,e,this.zipComment,this.encodeFileName);this.push({data:i,meta:{percent:100}})},u.prototype.prepareNextSource=function(){this.previous=this._sources.shift(),this.openedSource(this.previous.streamInfo),this.isPaused?this.previous.pause():this.previous.resume()},u.prototype.registerPrevious=function(e){this._sources.push(e);var t=this;return e.on(`data`,function(e){t.processChunk(e)}),e.on(`end`,function(){t.closedSource(t.previous.streamInfo),t._sources.length?t.prepareNextSource():t.end()}),e.on(`error`,function(e){t.error(e)}),this},u.prototype.resume=function(){return!!o.prototype.resume.call(this)&&(!this.previous&&this._sources.length?(this.prepareNextSource(),!0):this.previous||this._sources.length||this.generatedError?void 0:(this.end(),!0))},u.prototype.error=function(e){var t=this._sources;if(!o.prototype.error.call(this,e))return!1;for(var n=0;n<t.length;n++)try{t[n].error(e)}catch{}return!0},u.prototype.lock=function(){o.prototype.lock.call(this);for(var e=this._sources,t=0;t<e.length;t++)e[t].lock()},t.exports=u},{"../crc32":4,"../signature":23,"../stream/GenericWorker":28,"../utf8":31,"../utils":32}],9:[function(e,t,n){var r=e(`../compressions`),i=e(`./ZipFileWorker`);n.generateWorker=function(e,t,n){var a=new i(t.streamFiles,n,t.platform,t.encodeFileName),o=0;try{e.forEach(function(e,n){o++;var i=function(e,t){var n=e||t,i=r[n];if(!i)throw Error(n+` is not a valid compression method !`);return i}(n.options.compression,t.compression),s=n.options.compressionOptions||t.compressionOptions||{},c=n.dir,l=n.date;n._compressWorker(i,s).withStreamInfo(`file`,{name:e,dir:c,date:l,comment:n.comment||``,unixPermissions:n.unixPermissions,dosPermissions:n.dosPermissions}).pipe(a)}),a.entriesCount=o}catch(e){a.error(e)}return a}},{"../compressions":3,"./ZipFileWorker":8}],10:[function(e,t,n){function r(){if(!(this instanceof r))return new r;if(arguments.length)throw Error(`The constructor with parameters has been removed in JSZip 3.0, please check the upgrade guide.`);this.files=Object.create(null),this.comment=null,this.root=``,this.clone=function(){var e=new r;for(var t in this)typeof this[t]!=`function`&&(e[t]=this[t]);return e}}(r.prototype=e(`./object`)).loadAsync=e(`./load`),r.support=e(`./support`),r.defaults=e(`./defaults`),r.version=`3.10.2`,r.loadAsync=function(e,t){return new r().loadAsync(e,t)},r.external=e(`./external`),t.exports=r},{"./defaults":5,"./external":6,"./load":11,"./object":15,"./support":30}],11:[function(e,t,n){var r=e(`./utils`),i=e(`./external`),a=e(`./utf8`),o=e(`./zipEntries`),s=e(`./stream/Crc32Probe`),c=e(`./nodejsUtils`);function l(e){return new i.Promise(function(t,n){var r=e.decompressed.getContentWorker().pipe(new s);r.on(`error`,function(e){n(e)}).on(`end`,function(){r.streamInfo.crc32===e.decompressed.crc32?t():n(Error(`Corrupted zip : CRC32 mismatch`))}).resume()})}t.exports=function(e,t){var n=this;return t=r.extend(t||{},{base64:!1,checkCRC32:!1,optimizedBinaryString:!1,createFolders:!1,decodeFileName:a.utf8decode}),c.isNode&&c.isStream(e)?i.Promise.reject(Error(`JSZip can't accept a stream when loading a zip file.`)):r.prepareContent(`the loaded zip file`,e,!0,t.optimizedBinaryString,t.base64).then(function(e){var n=new o(t);return n.load(e),n}).then(function(e){var n=[i.Promise.resolve(e)],r=e.files;if(t.checkCRC32)for(var a=0;a<r.length;a++)n.push(l(r[a]));return i.Promise.all(n)}).then(function(e){for(var i=e.shift(),a=i.files,o=0;o<a.length;o++){var s=a[o],c=s.fileNameStr,l=r.resolve(s.fileNameStr);n.file(l,s.decompressed,{binary:!0,optimizedBinaryString:!0,date:s.date,dir:s.dir,comment:s.fileCommentStr.length?s.fileCommentStr:null,unixPermissions:s.unixPermissions,dosPermissions:s.dosPermissions,createFolders:t.createFolders}),s.dir||(n.file(l).unsafeOriginalName=c)}return i.zipComment.length&&(n.comment=i.zipComment),n})}},{"./external":6,"./nodejsUtils":14,"./stream/Crc32Probe":25,"./utf8":31,"./utils":32,"./zipEntries":33}],12:[function(e,t,n){var r=e(`../utils`),i=e(`../stream/GenericWorker`);function a(e,t){i.call(this,`Nodejs stream input adapter for `+e),this._upstreamEnded=!1,this._bindStream(t)}r.inherits(a,i),a.prototype._bindStream=function(e){var t=this;(this._stream=e).pause(),e.on(`data`,function(e){t.push({data:e,meta:{percent:0}})}).on(`error`,function(e){t.isPaused?this.generatedError=e:t.error(e)}).on(`end`,function(){t.isPaused?t._upstreamEnded=!0:t.end()})},a.prototype.pause=function(){return!!i.prototype.pause.call(this)&&(this._stream.pause(),!0)},a.prototype.resume=function(){return!!i.prototype.resume.call(this)&&(this._upstreamEnded?this.end():this._stream.resume(),!0)},t.exports=a},{"../stream/GenericWorker":28,"../utils":32}],13:[function(e,t,n){var r=e(`readable-stream`).Readable;function i(e,t,n){r.call(this,t),this._helper=e;var i=this;e.on(`data`,function(e,t){i.push(e)||i._helper.pause(),n&&n(t)}).on(`error`,function(e){i.emit(`error`,e)}).on(`end`,function(){i.push(null)})}e(`../utils`).inherits(i,r),i.prototype._read=function(){this._helper.resume()},t.exports=i},{"../utils":32,"readable-stream":16}],14:[function(e,t,n){t.exports={isNode:typeof Buffer<`u`,newBufferFrom:function(e,t){if(Buffer.from&&Buffer.from!==Uint8Array.from)return Buffer.from(e,t);if(typeof e==`number`)throw Error(`The "data" argument must not be a number`);return new Buffer(e,t)},allocBuffer:function(e){if(Buffer.alloc)return Buffer.alloc(e);var t=new Buffer(e);return t.fill(0),t},isBuffer:function(e){return Buffer.isBuffer(e)},isStream:function(e){return e&&typeof e.on==`function`&&typeof e.pause==`function`&&typeof e.resume==`function`}}},{}],15:[function(e,t,n){function r(e,t,n){var r,i=a.getTypeOf(t),s=a.extend(n||{},c);s.date=s.date||new Date,s.compression!==null&&(s.compression=s.compression.toUpperCase()),typeof s.unixPermissions==`string`&&(s.unixPermissions=parseInt(s.unixPermissions,8)),s.unixPermissions&&16384&s.unixPermissions&&(s.dir=!0),s.dosPermissions&&16&s.dosPermissions&&(s.dir=!0),s.dir&&(e=h(e)),s.createFolders&&(r=m(e))&&g.call(this,r,!0);var d=i===`string`&&!1===s.binary&&!1===s.base64;n&&n.binary!==void 0||(s.binary=!d),(t instanceof l&&t.uncompressedSize===0||s.dir||!t||t.length===0)&&(s.base64=!1,s.binary=!0,t=``,s.compression=`STORE`,i=`string`);var _=null;_=t instanceof l||t instanceof o?t:f.isNode&&f.isStream(t)?new p(e,t):a.prepareContent(e,t,s.binary,s.optimizedBinaryString,s.base64);var v=new u(e,_,s);this.files[e]=v}var i=e(`./utf8`),a=e(`./utils`),o=e(`./stream/GenericWorker`),s=e(`./stream/StreamHelper`),c=e(`./defaults`),l=e(`./compressedObject`),u=e(`./zipObject`),d=e(`./generate`),f=e(`./nodejsUtils`),p=e(`./nodejs/NodejsStreamInputAdapter`),m=function(e){e.slice(-1)===`/`&&(e=e.substring(0,e.length-1));var t=e.lastIndexOf(`/`);return 0<t?e.substring(0,t):``},h=function(e){return e.slice(-1)!==`/`&&(e+=`/`),e},g=function(e,t){return t=t===void 0?c.createFolders:t,e=h(e),this.files[e]||r.call(this,e,null,{dir:!0,createFolders:t}),this.files[e]};function _(e){return Object.prototype.toString.call(e)===`[object RegExp]`}t.exports={load:function(){throw Error(`This method has been removed in JSZip 3.0, please check the upgrade guide.`)},forEach:function(e){var t,n,r;for(t in this.files)r=this.files[t],(n=t.slice(this.root.length,t.length))&&t.slice(0,this.root.length)===this.root&&e(n,r)},filter:function(e){var t=[];return this.forEach(function(n,r){e(n,r)&&t.push(r)}),t},file:function(e,t,n){if(arguments.length!==1)return e=this.root+e,r.call(this,e,t,n),this;if(_(e)){var i=e;return this.filter(function(e,t){return!t.dir&&i.test(e)})}var a=this.files[this.root+e];return a&&!a.dir?a:null},folder:function(e){if(!e)return this;if(_(e))return this.filter(function(t,n){return n.dir&&e.test(t)});var t=this.root+e,n=g.call(this,t),r=this.clone();return r.root=n.name,r},remove:function(e){e=this.root+e;var t=this.files[e];if(t||=(e.slice(-1)!==`/`&&(e+=`/`),this.files[e]),t&&!t.dir)delete this.files[e];else for(var n=this.filter(function(t,n){return n.name.slice(0,e.length)===e}),r=0;r<n.length;r++)delete this.files[n[r].name];return this},generate:function(){throw Error(`This method has been removed in JSZip 3.0, please check the upgrade guide.`)},generateInternalStream:function(e){var t,n={};try{if((n=a.extend(e||{},{streamFiles:!1,compression:`STORE`,compressionOptions:null,type:``,platform:`DOS`,comment:null,mimeType:`application/zip`,encodeFileName:i.utf8encode})).type=n.type.toLowerCase(),n.compression=n.compression.toUpperCase(),n.type===`binarystring`&&(n.type=`string`),!n.type)throw Error(`No output type specified.`);a.checkSupport(n.type),n.platform!==`darwin`&&n.platform!==`freebsd`&&n.platform!==`linux`&&n.platform!==`sunos`||(n.platform=`UNIX`),n.platform===`win32`&&(n.platform=`DOS`);var r=n.comment||this.comment||``;t=d.generateWorker(this,n,r)}catch(e){(t=new o(`error`)).error(e)}return new s(t,n.type||`string`,n.mimeType)},generateAsync:function(e,t){return this.generateInternalStream(e).accumulate(t)},generateNodeStream:function(e,t){return(e||={}).type||(e.type=`nodebuffer`),this.generateInternalStream(e).toNodejsStream(t)}}},{"./compressedObject":2,"./defaults":5,"./generate":9,"./nodejs/NodejsStreamInputAdapter":12,"./nodejsUtils":14,"./stream/GenericWorker":28,"./stream/StreamHelper":29,"./utf8":31,"./utils":32,"./zipObject":35}],16:[function(e,t,n){t.exports=e(`stream`)},{stream:void 0}],17:[function(e,t,n){var r=e(`./DataReader`);function i(e){r.call(this,e);for(var t=0;t<this.data.length;t++)e[t]=255&e[t]}e(`../utils`).inherits(i,r),i.prototype.byteAt=function(e){return this.data[this.zero+e]},i.prototype.lastIndexOfSignature=function(e){for(var t=e.charCodeAt(0),n=e.charCodeAt(1),r=e.charCodeAt(2),i=e.charCodeAt(3),a=this.length-4;0<=a;--a)if(this.data[a]===t&&this.data[a+1]===n&&this.data[a+2]===r&&this.data[a+3]===i)return a-this.zero;return-1},i.prototype.readAndCheckSignature=function(e){var t=e.charCodeAt(0),n=e.charCodeAt(1),r=e.charCodeAt(2),i=e.charCodeAt(3),a=this.readData(4);return t===a[0]&&n===a[1]&&r===a[2]&&i===a[3]},i.prototype.readData=function(e){if(this.checkOffset(e),e===0)return[];var t=this.data.slice(this.zero+this.index,this.zero+this.index+e);return this.index+=e,t},t.exports=i},{"../utils":32,"./DataReader":18}],18:[function(e,t,n){var r=e(`../utils`);function i(e){this.data=e,this.length=e.length,this.index=0,this.zero=0}i.prototype={checkOffset:function(e){this.checkIndex(this.index+e)},checkIndex:function(e){if(this.length<this.zero+e||e<0)throw Error(`End of data reached (data length = `+this.length+`, asked index = `+e+`). Corrupted zip ?`)},setIndex:function(e){this.checkIndex(e),this.index=e},skip:function(e){this.setIndex(this.index+e)},byteAt:function(){},readInt:function(e){var t,n=0;for(this.checkOffset(e),t=this.index+e-1;t>=this.index;t--)n=(n<<8)+this.byteAt(t);return this.index+=e,n},readString:function(e){return r.transformTo(`string`,this.readData(e))},readData:function(){},lastIndexOfSignature:function(){},readAndCheckSignature:function(){},readDate:function(){var e=this.readInt(4);return new Date(Date.UTC(1980+(e>>25&127),(e>>21&15)-1,e>>16&31,e>>11&31,e>>5&63,(31&e)<<1))}},t.exports=i},{"../utils":32}],19:[function(e,t,n){var r=e(`./Uint8ArrayReader`);function i(e){r.call(this,e)}e(`../utils`).inherits(i,r),i.prototype.readData=function(e){this.checkOffset(e);var t=this.data.slice(this.zero+this.index,this.zero+this.index+e);return this.index+=e,t},t.exports=i},{"../utils":32,"./Uint8ArrayReader":21}],20:[function(e,t,n){var r=e(`./DataReader`);function i(e){r.call(this,e)}e(`../utils`).inherits(i,r),i.prototype.byteAt=function(e){return this.data.charCodeAt(this.zero+e)},i.prototype.lastIndexOfSignature=function(e){return this.data.lastIndexOf(e)-this.zero},i.prototype.readAndCheckSignature=function(e){return e===this.readData(4)},i.prototype.readData=function(e){this.checkOffset(e);var t=this.data.slice(this.zero+this.index,this.zero+this.index+e);return this.index+=e,t},t.exports=i},{"../utils":32,"./DataReader":18}],21:[function(e,t,n){var r=e(`./ArrayReader`);function i(e){r.call(this,e)}e(`../utils`).inherits(i,r),i.prototype.readData=function(e){if(this.checkOffset(e),e===0)return new Uint8Array;var t=this.data.subarray(this.zero+this.index,this.zero+this.index+e);return this.index+=e,t},t.exports=i},{"../utils":32,"./ArrayReader":17}],22:[function(e,t,n){var r=e(`../utils`),i=e(`../support`),a=e(`./ArrayReader`),o=e(`./StringReader`),s=e(`./NodeBufferReader`),c=e(`./Uint8ArrayReader`);t.exports=function(e){var t=r.getTypeOf(e);return r.checkSupport(t),t!==`string`||i.uint8array?t===`nodebuffer`?new s(e):i.uint8array?new c(r.transformTo(`uint8array`,e)):new a(r.transformTo(`array`,e)):new o(e)}},{"../support":30,"../utils":32,"./ArrayReader":17,"./NodeBufferReader":19,"./StringReader":20,"./Uint8ArrayReader":21}],23:[function(e,t,n){n.LOCAL_FILE_HEADER=`PK`,n.CENTRAL_FILE_HEADER=`PK`,n.CENTRAL_DIRECTORY_END=`PK`,n.ZIP64_CENTRAL_DIRECTORY_LOCATOR=`PK\x07`,n.ZIP64_CENTRAL_DIRECTORY_END=`PK`,n.DATA_DESCRIPTOR=`PK\x07\b`},{}],24:[function(e,t,n){var r=e(`./GenericWorker`),i=e(`../utils`);function a(e){r.call(this,`ConvertWorker to `+e),this.destType=e}i.inherits(a,r),a.prototype.processChunk=function(e){this.push({data:i.transformTo(this.destType,e.data),meta:e.meta})},t.exports=a},{"../utils":32,"./GenericWorker":28}],25:[function(e,t,n){var r=e(`./GenericWorker`),i=e(`../crc32`);function a(){r.call(this,`Crc32Probe`),this.withStreamInfo(`crc32`,0)}e(`../utils`).inherits(a,r),a.prototype.processChunk=function(e){this.streamInfo.crc32=i(e.data,this.streamInfo.crc32||0),this.push(e)},t.exports=a},{"../crc32":4,"../utils":32,"./GenericWorker":28}],26:[function(e,t,n){var r=e(`../utils`),i=e(`./GenericWorker`);function a(e){i.call(this,`DataLengthProbe for `+e),this.propName=e,this.withStreamInfo(e,0)}r.inherits(a,i),a.prototype.processChunk=function(e){if(e){var t=this.streamInfo[this.propName]||0;this.streamInfo[this.propName]=t+e.data.length}i.prototype.processChunk.call(this,e)},t.exports=a},{"../utils":32,"./GenericWorker":28}],27:[function(e,t,n){var r=e(`../utils`),i=e(`./GenericWorker`);function a(e){i.call(this,`DataWorker`);var t=this;this.dataIsReady=!1,this.index=0,this.max=0,this.data=null,this.type=``,this._tickScheduled=!1,e.then(function(e){t.dataIsReady=!0,t.data=e,t.max=e&&e.length||0,t.type=r.getTypeOf(e),t.isPaused||t._tickAndRepeat()},function(e){t.error(e)})}r.inherits(a,i),a.prototype.cleanUp=function(){i.prototype.cleanUp.call(this),this.data=null},a.prototype.resume=function(){return!!i.prototype.resume.call(this)&&(!this._tickScheduled&&this.dataIsReady&&(this._tickScheduled=!0,r.delay(this._tickAndRepeat,[],this)),!0)},a.prototype._tickAndRepeat=function(){this._tickScheduled=!1,this.isPaused||this.isFinished||(this._tick(),this.isFinished||(r.delay(this._tickAndRepeat,[],this),this._tickScheduled=!0))},a.prototype._tick=function(){if(this.isPaused||this.isFinished)return!1;var e=null,t=Math.min(this.max,this.index+16384);if(this.index>=this.max)return this.end();switch(this.type){case`string`:e=this.data.substring(this.index,t);break;case`uint8array`:e=this.data.subarray(this.index,t);break;case`array`:case`nodebuffer`:e=this.data.slice(this.index,t)}return this.index=t,this.push({data:e,meta:{percent:this.max?this.index/this.max*100:0}})},t.exports=a},{"../utils":32,"./GenericWorker":28}],28:[function(e,t,n){function r(e){this.name=e||`default`,this.streamInfo={},this.generatedError=null,this.extraStreamInfo={},this.isPaused=!0,this.isFinished=!1,this.isLocked=!1,this._listeners={data:[],end:[],error:[]},this.previous=null}r.prototype={push:function(e){this.emit(`data`,e)},end:function(){if(this.isFinished)return!1;this.flush();try{this.emit(`end`),this.cleanUp(),this.isFinished=!0}catch(e){this.emit(`error`,e)}return!0},error:function(e){return!this.isFinished&&(this.isPaused?this.generatedError=e:(this.isFinished=!0,this.emit(`error`,e),this.previous&&this.previous.error(e),this.cleanUp()),!0)},on:function(e,t){return this._listeners[e].push(t),this},cleanUp:function(){this.streamInfo=this.generatedError=this.extraStreamInfo=null,this._listeners=[]},emit:function(e,t){if(this._listeners[e])for(var n=0;n<this._listeners[e].length;n++)this._listeners[e][n].call(this,t)},pipe:function(e){return e.registerPrevious(this)},registerPrevious:function(e){if(this.isLocked)throw Error(`The stream '`+this+`' has already been used.`);this.streamInfo=e.streamInfo,this.mergeStreamInfo(),this.previous=e;var t=this;return e.on(`data`,function(e){t.processChunk(e)}),e.on(`end`,function(){t.end()}),e.on(`error`,function(e){t.error(e)}),this},pause:function(){return!this.isPaused&&!this.isFinished&&(this.isPaused=!0,this.previous&&this.previous.pause(),!0)},resume:function(){if(!this.isPaused||this.isFinished)return!1;var e=this.isPaused=!1;return this.generatedError&&(this.error(this.generatedError),e=!0),this.previous&&this.previous.resume(),!e},flush:function(){},processChunk:function(e){this.push(e)},withStreamInfo:function(e,t){return this.extraStreamInfo[e]=t,this.mergeStreamInfo(),this},mergeStreamInfo:function(){for(var e in this.extraStreamInfo)Object.prototype.hasOwnProperty.call(this.extraStreamInfo,e)&&(this.streamInfo[e]=this.extraStreamInfo[e])},lock:function(){if(this.isLocked)throw Error(`The stream '`+this+`' has already been used.`);this.isLocked=!0,this.previous&&this.previous.lock()},toString:function(){var e=`Worker `+this.name;return this.previous?this.previous+` -> `+e:e}},t.exports=r},{}],29:[function(e,t,n){var r=e(`../utils`),i=e(`./ConvertWorker`),a=e(`./GenericWorker`),o=e(`../base64`),s=e(`../support`),c=e(`../external`),l=null;if(s.nodestream)try{l=e(`../nodejs/NodejsStreamOutputAdapter`)}catch{}function u(e,t){return new c.Promise(function(n,i){var a=[],s=e._internalType,c=e._outputType,l=e._mimeType;e.on(`data`,function(e,n){a.push(e),t&&t(n)}).on(`error`,function(e){a=[],i(e)}).on(`end`,function(){try{n(function(e,t,n){switch(e){case`blob`:return r.newBlob(r.transformTo(`arraybuffer`,t),n);case`base64`:return o.encode(t);default:return r.transformTo(e,t)}}(c,function(e,t){var n,r=0,i=null,a=0;for(n=0;n<t.length;n++)a+=t[n].length;switch(e){case`string`:return t.join(``);case`array`:return Array.prototype.concat.apply([],t);case`uint8array`:for(i=new Uint8Array(a),n=0;n<t.length;n++)i.set(t[n],r),r+=t[n].length;return i;case`nodebuffer`:return Buffer.concat(t);default:throw Error(`concat : unsupported type '`+e+`'`)}}(s,a),l))}catch(e){i(e)}a=[]}).resume()})}function d(e,t,n){var o=t;switch(t){case`blob`:case`arraybuffer`:o=`uint8array`;break;case`base64`:o=`string`}try{this._internalType=o,this._outputType=t,this._mimeType=n,r.checkSupport(o),this._worker=e.pipe(new i(o)),e.lock()}catch(e){this._worker=new a(`error`),this._worker.error(e)}}d.prototype={accumulate:function(e){return u(this,e)},on:function(e,t){var n=this;return e===`data`?this._worker.on(e,function(e){t.call(n,e.data,e.meta)}):this._worker.on(e,function(){r.delay(t,arguments,n)}),this},resume:function(){return r.delay(this._worker.resume,[],this._worker),this},pause:function(){return this._worker.pause(),this},toNodejsStream:function(e){if(r.checkSupport(`nodestream`),this._outputType!==`nodebuffer`)throw Error(this._outputType+` is not supported by this method`);return new l(this,{objectMode:this._outputType!==`nodebuffer`},e)}},t.exports=d},{"../base64":1,"../external":6,"../nodejs/NodejsStreamOutputAdapter":13,"../support":30,"../utils":32,"./ConvertWorker":24,"./GenericWorker":28}],30:[function(e,t,n){if(n.base64=!0,n.array=!0,n.string=!0,n.arraybuffer=typeof ArrayBuffer<`u`&&typeof Uint8Array<`u`,n.nodebuffer=typeof Buffer<`u`,n.uint8array=typeof Uint8Array<`u`,typeof ArrayBuffer>`u`)n.blob=!1;else{var r=new ArrayBuffer(0);try{n.blob=new Blob([r],{type:`application/zip`}).size===0}catch{try{var i=new(self.BlobBuilder||self.WebKitBlobBuilder||self.MozBlobBuilder||self.MSBlobBuilder);i.append(r),n.blob=i.getBlob(`application/zip`).size===0}catch{n.blob=!1}}}try{n.nodestream=!!e(`readable-stream`).Readable}catch{n.nodestream=!1}},{"readable-stream":16}],31:[function(e,t,n){for(var r=e(`./utils`),i=e(`./support`),a=e(`./nodejsUtils`),o=e(`./stream/GenericWorker`),s=Array(256),c=0;c<256;c++)s[c]=252<=c?6:248<=c?5:240<=c?4:224<=c?3:192<=c?2:1;s[254]=s[254]=1;function l(){o.call(this,`utf-8 decode`),this.leftOver=null}function u(){o.call(this,`utf-8 encode`)}n.utf8encode=function(e){return i.nodebuffer?a.newBufferFrom(e,`utf-8`):function(e){var t,n,r,a,o,s=e.length,c=0;for(a=0;a<s;a++)(64512&(n=e.charCodeAt(a)))==55296&&a+1<s&&(64512&(r=e.charCodeAt(a+1)))==56320&&(n=65536+(n-55296<<10)+(r-56320),a++),c+=n<128?1:n<2048?2:n<65536?3:4;for(t=i.uint8array?new Uint8Array(c):Array(c),a=o=0;o<c;a++)(64512&(n=e.charCodeAt(a)))==55296&&a+1<s&&(64512&(r=e.charCodeAt(a+1)))==56320&&(n=65536+(n-55296<<10)+(r-56320),a++),n<128?t[o++]=n:(n<2048?t[o++]=192|n>>>6:(n<65536?t[o++]=224|n>>>12:(t[o++]=240|n>>>18,t[o++]=128|n>>>12&63),t[o++]=128|n>>>6&63),t[o++]=128|63&n);return t}(e)},n.utf8decode=function(e){return i.nodebuffer?r.transformTo(`nodebuffer`,e).toString(`utf-8`):function(e){var t,n,i,a,o=e.length,c=Array(2*o);for(t=n=0;t<o;)if((i=e[t++])<128)c[n++]=i;else if(4<(a=s[i]))c[n++]=65533,t+=a-1;else{for(i&=a===2?31:a===3?15:7;1<a&&t<o;)i=i<<6|63&e[t++],a--;1<a?c[n++]=65533:i<65536?c[n++]=i:(i-=65536,c[n++]=55296|i>>10&1023,c[n++]=56320|1023&i)}return c.length!==n&&(c.subarray?c=c.subarray(0,n):c.length=n),r.applyFromCharCode(c)}(e=r.transformTo(i.uint8array?`uint8array`:`array`,e))},r.inherits(l,o),l.prototype.processChunk=function(e){var t=r.transformTo(i.uint8array?`uint8array`:`array`,e.data);if(this.leftOver&&this.leftOver.length){if(i.uint8array){var a=t;(t=new Uint8Array(a.length+this.leftOver.length)).set(this.leftOver,0),t.set(a,this.leftOver.length)}else t=this.leftOver.concat(t);this.leftOver=null}var o=function(e,t){var n;for((t||=e.length)>e.length&&(t=e.length),n=t-1;0<=n&&(192&e[n])==128;)n--;return n<0||n===0?t:n+s[e[n]]>t?n:t}(t),c=t;o!==t.length&&(i.uint8array?(c=t.subarray(0,o),this.leftOver=t.subarray(o,t.length)):(c=t.slice(0,o),this.leftOver=t.slice(o,t.length))),this.push({data:n.utf8decode(c),meta:e.meta})},l.prototype.flush=function(){this.leftOver&&this.leftOver.length&&(this.push({data:n.utf8decode(this.leftOver),meta:{}}),this.leftOver=null)},n.Utf8DecodeWorker=l,r.inherits(u,o),u.prototype.processChunk=function(e){this.push({data:n.utf8encode(e.data),meta:e.meta})},n.Utf8EncodeWorker=u},{"./nodejsUtils":14,"./stream/GenericWorker":28,"./support":30,"./utils":32}],32:[function(e,t,n){var r=e(`./support`),i=e(`./base64`),a=e(`./nodejsUtils`),o=e(`./external`);function s(e){return e}function c(e,t){for(var n=0;n<e.length;++n)t[n]=255&e.charCodeAt(n);return t}e(`setimmediate`),n.newBlob=function(e,t){n.checkSupport(`blob`);try{return new Blob([e],{type:t})}catch{try{var r=new(self.BlobBuilder||self.WebKitBlobBuilder||self.MozBlobBuilder||self.MSBlobBuilder);return r.append(e),r.getBlob(t)}catch{throw Error(`Bug : can't construct the Blob.`)}}};var l={stringifyByChunk:function(e,t,n){var r=[],i=0,a=e.length;if(a<=n)return String.fromCharCode.apply(null,e);for(;i<a;)t===`array`||t===`nodebuffer`?r.push(String.fromCharCode.apply(null,e.slice(i,Math.min(i+n,a)))):r.push(String.fromCharCode.apply(null,e.subarray(i,Math.min(i+n,a)))),i+=n;return r.join(``)},stringifyByChar:function(e){for(var t=``,n=0;n<e.length;n++)t+=String.fromCharCode(e[n]);return t},applyCanBeUsed:{uint8array:function(){try{return r.uint8array&&String.fromCharCode.apply(null,new Uint8Array(1)).length===1}catch{return!1}}(),nodebuffer:function(){try{return r.nodebuffer&&String.fromCharCode.apply(null,a.allocBuffer(1)).length===1}catch{return!1}}()}};function u(e){var t=65536,r=n.getTypeOf(e),i=!0;if(r===`uint8array`?i=l.applyCanBeUsed.uint8array:r===`nodebuffer`&&(i=l.applyCanBeUsed.nodebuffer),i)for(;1<t;)try{return l.stringifyByChunk(e,r,t)}catch{t=Math.floor(t/2)}return l.stringifyByChar(e)}function d(e,t){for(var n=0;n<e.length;n++)t[n]=e[n];return t}n.applyFromCharCode=u;var f={};f.string={string:s,array:function(e){return c(e,Array(e.length))},arraybuffer:function(e){return f.string.uint8array(e).buffer},uint8array:function(e){return c(e,new Uint8Array(e.length))},nodebuffer:function(e){return c(e,a.allocBuffer(e.length))}},f.array={string:u,array:s,arraybuffer:function(e){return new Uint8Array(e).buffer},uint8array:function(e){return new Uint8Array(e)},nodebuffer:function(e){return a.newBufferFrom(e)}},f.arraybuffer={string:function(e){return u(new Uint8Array(e))},array:function(e){return d(new Uint8Array(e),Array(e.byteLength))},arraybuffer:s,uint8array:function(e){return new Uint8Array(e)},nodebuffer:function(e){return a.newBufferFrom(new Uint8Array(e))}},f.uint8array={string:u,array:function(e){return d(e,Array(e.length))},arraybuffer:function(e){return e.buffer},uint8array:s,nodebuffer:function(e){return a.newBufferFrom(e)}},f.nodebuffer={string:u,array:function(e){return d(e,Array(e.length))},arraybuffer:function(e){return f.nodebuffer.uint8array(e).buffer},uint8array:function(e){return d(e,new Uint8Array(e.length))},nodebuffer:s},n.transformTo=function(e,t){return t||=``,e?(n.checkSupport(e),f[n.getTypeOf(t)][e](t)):t},n.resolve=function(e){for(var t=e.split(`/`),n=[],r=0;r<t.length;r++){var i=t[r];i===`.`||i===``&&r!==0&&r!==t.length-1||(i===`..`?n.pop():n.push(i))}return n.join(`/`)},n.getTypeOf=function(e){if(typeof e==`string`)return`string`;var t=Object.prototype.toString.call(e);return t===`[object Array]`?`array`:r.nodebuffer&&a.isBuffer(e)?`nodebuffer`:r.uint8array&&t===`[object Uint8Array]`?`uint8array`:r.arraybuffer&&t===`[object ArrayBuffer]`?`arraybuffer`:void 0},n.checkSupport=function(e){if(!r[e.toLowerCase()])throw Error(e+` is not supported by this platform`)},n.MAX_VALUE_16BITS=65535,n.MAX_VALUE_32BITS=-1,n.pretty=function(e){var t,n,r=``;for(n=0;n<(e||``).length;n++)r+=`\\x`+((t=e.charCodeAt(n))<16?`0`:``)+t.toString(16).toUpperCase();return r},n.delay=function(e,t,n){setImmediate(function(){e.apply(n||null,t||[])})},n.inherits=function(e,t){function n(){}n.prototype=t.prototype,e.prototype=new n},n.extend=function(){var e,t,n={};for(e=0;e<arguments.length;e++)for(t in arguments[e])Object.prototype.hasOwnProperty.call(arguments[e],t)&&n[t]===void 0&&(n[t]=arguments[e][t]);return n},n.prepareContent=function(e,t,a,s,l){return o.Promise.resolve(t).then(function(t){return r.blob&&(t instanceof Blob||[`[object File]`,`[object Blob]`].indexOf(Object.prototype.toString.call(t))!==-1)?Blob.prototype.arrayBuffer===void 0?typeof FileReader<`u`?new o.Promise(function(e,n){var r=new FileReader;r.onload=function(t){e(t.target.result)},r.onerror=function(e){n(e.target.error)},r.readAsArrayBuffer(t)}):o.Promise.reject(Error(e+` is a Blob, but we have no way of reading it.`)):t.arrayBuffer():t}).then(function(t){var u=n.getTypeOf(t);return u?(u===`arraybuffer`?t=n.transformTo(`uint8array`,t):u===`string`&&(l?t=i.decode(t):a&&!0!==s&&(t=function(e){return c(e,r.uint8array?new Uint8Array(e.length):Array(e.length))}(t))),t):o.Promise.reject(Error(`Can't read the data of '`+e+`'. Is it in a supported JavaScript type (String, Blob, ArrayBuffer, etc) ?`))})}},{"./base64":1,"./external":6,"./nodejsUtils":14,"./support":30,setimmediate:54}],33:[function(e,t,n){var r=e(`./reader/readerFor`),i=e(`./utils`),a=e(`./signature`),o=e(`./zipEntry`),s=e(`./support`);function c(e){this.files=[],this.loadOptions=e}c.prototype={checkSignature:function(e){if(!this.reader.readAndCheckSignature(e)){this.reader.index-=4;var t=this.reader.readString(4);throw Error(`Corrupted zip or bug: unexpected signature (`+i.pretty(t)+`, expected `+i.pretty(e)+`)`)}},isSignature:function(e,t){var n=this.reader.index;this.reader.setIndex(e);var r=this.reader.readString(4)===t;return this.reader.setIndex(n),r},readBlockEndOfCentral:function(){this.diskNumber=this.reader.readInt(2),this.diskWithCentralDirStart=this.reader.readInt(2),this.centralDirRecordsOnThisDisk=this.reader.readInt(2),this.centralDirRecords=this.reader.readInt(2),this.centralDirSize=this.reader.readInt(4),this.centralDirOffset=this.reader.readInt(4),this.zipCommentLength=this.reader.readInt(2);var e=this.reader.readData(this.zipCommentLength),t=s.uint8array?`uint8array`:`array`,n=i.transformTo(t,e);this.zipComment=this.loadOptions.decodeFileName(n)},readBlockZip64EndOfCentral:function(){this.zip64EndOfCentralSize=this.reader.readInt(8),this.reader.skip(4),this.diskNumber=this.reader.readInt(4),this.diskWithCentralDirStart=this.reader.readInt(4),this.centralDirRecordsOnThisDisk=this.reader.readInt(8),this.centralDirRecords=this.reader.readInt(8),this.centralDirSize=this.reader.readInt(8),this.centralDirOffset=this.reader.readInt(8),this.zip64ExtensibleData={};for(var e,t,n,r=this.zip64EndOfCentralSize-44;0<r;)e=this.reader.readInt(2),t=this.reader.readInt(4),n=this.reader.readData(t),this.zip64ExtensibleData[e]={id:e,length:t,value:n}},readBlockZip64EndOfCentralLocator:function(){if(this.diskWithZip64CentralDirStart=this.reader.readInt(4),this.relativeOffsetEndOfZip64CentralDir=this.reader.readInt(8),this.disksCount=this.reader.readInt(4),1<this.disksCount)throw Error(`Multi-volumes zip are not supported`)},readLocalFiles:function(){for(var e=0,t;e<this.files.length;e++)t=this.files[e],this.reader.setIndex(t.localHeaderOffset),this.checkSignature(a.LOCAL_FILE_HEADER),t.readLocalPart(this.reader),t.handleUTF8(),t.processAttributes()},readCentralDir:function(){var e;for(this.reader.setIndex(this.centralDirOffset);this.reader.readAndCheckSignature(a.CENTRAL_FILE_HEADER);)(e=new o({zip64:this.zip64},this.loadOptions)).readCentralPart(this.reader),this.files.push(e);if(this.centralDirRecords!==this.files.length&&this.centralDirRecords!==0&&this.files.length===0)throw Error(`Corrupted zip or bug: expected `+this.centralDirRecords+` records in central dir, got `+this.files.length)},readEndOfCentral:function(){var e=this.reader.lastIndexOfSignature(a.CENTRAL_DIRECTORY_END);if(e<0)throw this.isSignature(0,a.LOCAL_FILE_HEADER)?Error(`Corrupted zip: can't find end of central directory`):Error(`Can't find end of central directory : is this a zip file ? If it is, see https://stuk.github.io/jszip/documentation/howto/read_zip.html`);this.reader.setIndex(e);var t=e;if(this.checkSignature(a.CENTRAL_DIRECTORY_END),this.readBlockEndOfCentral(),this.diskNumber===i.MAX_VALUE_16BITS||this.diskWithCentralDirStart===i.MAX_VALUE_16BITS||this.centralDirRecordsOnThisDisk===i.MAX_VALUE_16BITS||this.centralDirRecords===i.MAX_VALUE_16BITS||this.centralDirSize===i.MAX_VALUE_32BITS||this.centralDirOffset===i.MAX_VALUE_32BITS){if(this.zip64=!0,(e=this.reader.lastIndexOfSignature(a.ZIP64_CENTRAL_DIRECTORY_LOCATOR))<0)throw Error(`Corrupted zip: can't find the ZIP64 end of central directory locator`);if(this.reader.setIndex(e),this.checkSignature(a.ZIP64_CENTRAL_DIRECTORY_LOCATOR),this.readBlockZip64EndOfCentralLocator(),!this.isSignature(this.relativeOffsetEndOfZip64CentralDir,a.ZIP64_CENTRAL_DIRECTORY_END)&&(this.relativeOffsetEndOfZip64CentralDir=this.reader.lastIndexOfSignature(a.ZIP64_CENTRAL_DIRECTORY_END),this.relativeOffsetEndOfZip64CentralDir<0))throw Error(`Corrupted zip: can't find the ZIP64 end of central directory`);this.reader.setIndex(this.relativeOffsetEndOfZip64CentralDir),this.checkSignature(a.ZIP64_CENTRAL_DIRECTORY_END),this.readBlockZip64EndOfCentral()}var n=this.centralDirOffset+this.centralDirSize;this.zip64&&(n+=20,n+=12+this.zip64EndOfCentralSize);var r=t-n;if(0<r)this.isSignature(t,a.CENTRAL_FILE_HEADER)||(this.reader.zero=r);else if(r<0)throw Error(`Corrupted zip: missing `+Math.abs(r)+` bytes.`)},prepareReader:function(e){this.reader=r(e)},load:function(e){this.prepareReader(e),this.readEndOfCentral(),this.readCentralDir(),this.readLocalFiles()}},t.exports=c},{"./reader/readerFor":22,"./signature":23,"./support":30,"./utils":32,"./zipEntry":34}],34:[function(e,t,n){var r=e(`./reader/readerFor`),i=e(`./utils`),a=e(`./compressedObject`),o=e(`./crc32`),s=e(`./utf8`),c=e(`./compressions`),l=e(`./support`);function u(e,t){this.options=e,this.loadOptions=t}u.prototype={isEncrypted:function(){return(1&this.bitFlag)==1},useUTF8:function(){return(2048&this.bitFlag)==2048},readLocalPart:function(e){var t,n;if(e.skip(22),this.fileNameLength=e.readInt(2),n=e.readInt(2),this.fileName=e.readData(this.fileNameLength),e.skip(n),this.compressedSize===-1||this.uncompressedSize===-1)throw Error(`Bug or corrupted zip : didn't get enough information from the central directory (compressedSize === -1 || uncompressedSize === -1)`);if((t=function(e){for(var t in c)if(Object.prototype.hasOwnProperty.call(c,t)&&c[t].magic===e)return c[t];return null}(this.compressionMethod))===null)throw Error(`Corrupted zip : compression `+i.pretty(this.compressionMethod)+` unknown (inner file : `+i.transformTo(`string`,this.fileName)+`)`);this.decompressed=new a(this.compressedSize,this.uncompressedSize,this.crc32,t,e.readData(this.compressedSize))},readCentralPart:function(e){this.versionMadeBy=e.readInt(2),e.skip(2),this.bitFlag=e.readInt(2),this.compressionMethod=e.readString(2),this.date=e.readDate(),this.crc32=e.readInt(4),this.compressedSize=e.readInt(4),this.uncompressedSize=e.readInt(4);var t=e.readInt(2);if(this.extraFieldsLength=e.readInt(2),this.fileCommentLength=e.readInt(2),this.diskNumberStart=e.readInt(2),this.internalFileAttributes=e.readInt(2),this.externalFileAttributes=e.readInt(4),this.localHeaderOffset=e.readInt(4),this.isEncrypted())throw Error(`Encrypted zip are not supported`);e.skip(t),this.readExtraFields(e),this.parseZIP64ExtraField(e),this.fileComment=e.readData(this.fileCommentLength)},processAttributes:function(){this.unixPermissions=null,this.dosPermissions=null;var e=this.versionMadeBy>>8;this.dir=!!(16&this.externalFileAttributes),e==0&&(this.dosPermissions=63&this.externalFileAttributes),e==3&&(this.unixPermissions=this.externalFileAttributes>>16&65535),this.dir||this.fileNameStr.slice(-1)!==`/`||(this.dir=!0)},parseZIP64ExtraField:function(){if(this.extraFields[1]){var e=r(this.extraFields[1].value);this.uncompressedSize===i.MAX_VALUE_32BITS&&(this.uncompressedSize=e.readInt(8)),this.compressedSize===i.MAX_VALUE_32BITS&&(this.compressedSize=e.readInt(8)),this.localHeaderOffset===i.MAX_VALUE_32BITS&&(this.localHeaderOffset=e.readInt(8)),this.diskNumberStart===i.MAX_VALUE_32BITS&&(this.diskNumberStart=e.readInt(4))}},readExtraFields:function(e){var t,n,r,i=e.index+this.extraFieldsLength;for(this.extraFields||={};e.index+4<i;)t=e.readInt(2),n=e.readInt(2),r=e.readData(n),this.extraFields[t]={id:t,length:n,value:r};e.setIndex(i)},handleUTF8:function(){var e=l.uint8array?`uint8array`:`array`;if(this.useUTF8())this.fileNameStr=s.utf8decode(this.fileName),this.fileCommentStr=s.utf8decode(this.fileComment);else{var t=this.findExtraFieldUnicodePath();if(t!==null)this.fileNameStr=t;else{var n=i.transformTo(e,this.fileName);this.fileNameStr=this.loadOptions.decodeFileName(n)}var r=this.findExtraFieldUnicodeComment();if(r!==null)this.fileCommentStr=r;else{var a=i.transformTo(e,this.fileComment);this.fileCommentStr=this.loadOptions.decodeFileName(a)}}},findExtraFieldUnicodePath:function(){var e=this.extraFields[28789];if(e){var t=r(e.value);return t.readInt(1)===1&&o(this.fileName)===t.readInt(4)?s.utf8decode(t.readData(e.length-5)):null}return null},findExtraFieldUnicodeComment:function(){var e=this.extraFields[25461];if(e){var t=r(e.value);return t.readInt(1)===1&&o(this.fileComment)===t.readInt(4)?s.utf8decode(t.readData(e.length-5)):null}return null}},t.exports=u},{"./compressedObject":2,"./compressions":3,"./crc32":4,"./reader/readerFor":22,"./support":30,"./utf8":31,"./utils":32}],35:[function(e,t,n){function r(e,t,n){this.name=e,this.dir=n.dir,this.date=n.date,this.comment=n.comment,this.unixPermissions=n.unixPermissions,this.dosPermissions=n.dosPermissions,this._data=t,this._dataBinary=n.binary,this.options={compression:n.compression,compressionOptions:n.compressionOptions}}var i=e(`./stream/StreamHelper`),a=e(`./stream/DataWorker`),o=e(`./utf8`),s=e(`./compressedObject`),c=e(`./stream/GenericWorker`);r.prototype={internalStream:function(e){var t=null,n=`string`;try{if(!e)throw Error(`No output type specified.`);var r=(n=e.toLowerCase())===`string`||n===`text`;n!==`binarystring`&&n!==`text`||(n=`string`),t=this._decompressWorker();var a=!this._dataBinary;a&&!r&&(t=t.pipe(new o.Utf8EncodeWorker)),!a&&r&&(t=t.pipe(new o.Utf8DecodeWorker))}catch(e){(t=new c(`error`)).error(e)}return new i(t,n,``)},async:function(e,t){return this.internalStream(e).accumulate(t)},nodeStream:function(e,t){return this.internalStream(e||`nodebuffer`).toNodejsStream(t)},_compressWorker:function(e,t){if(this._data instanceof s&&this._data.compression.magic===e.magic)return this._data.getCompressedWorker();var n=this._decompressWorker();return this._dataBinary||(n=n.pipe(new o.Utf8EncodeWorker)),s.createWorkerFrom(n,e,t)},_decompressWorker:function(){return this._data instanceof s?this._data.getContentWorker():this._data instanceof c?this._data:new a(this._data)}};for(var l=[`asText`,`asBinary`,`asNodeBuffer`,`asUint8Array`,`asArrayBuffer`],u=function(){throw Error(`This method has been removed in JSZip 3.0, please check the upgrade guide.`)},d=0;d<l.length;d++)r.prototype[l[d]]=u;t.exports=r},{"./compressedObject":2,"./stream/DataWorker":27,"./stream/GenericWorker":28,"./stream/StreamHelper":29,"./utf8":31}],36:[function(e,t,n){(function(e){var n,r,i=e.MutationObserver||e.WebKitMutationObserver;if(i){var a=0,o=new i(u),s=e.document.createTextNode(``);o.observe(s,{characterData:!0}),n=function(){s.data=a=++a%2}}else if(e.setImmediate||e.MessageChannel===void 0)n=`document`in e&&`onreadystatechange`in e.document.createElement(`script`)?function(){var t=e.document.createElement(`script`);t.onreadystatechange=function(){u(),t.onreadystatechange=null,t.parentNode.removeChild(t),t=null},e.document.documentElement.appendChild(t)}:function(){setTimeout(u,0)};else{var c=new e.MessageChannel;c.port1.onmessage=u,n=function(){c.port2.postMessage(0)}}var l=[];function u(){var e,t;r=!0;for(var n=l.length;n;){for(t=l,l=[],e=-1;++e<n;)t[e]();n=l.length}r=!1}t.exports=function(e){l.push(e)!==1||r||n()}}).call(this,typeof global<`u`?global:typeof self<`u`?self:typeof window<`u`?window:{})},{}],37:[function(e,t,n){var r=e(`immediate`);function i(){}var a={},o=[`REJECTED`],s=[`FULFILLED`],c=[`PENDING`];function l(e){if(typeof e!=`function`)throw TypeError(`resolver must be a function`);this.state=c,this.queue=[],this.outcome=void 0,e!==i&&p(this,e)}function u(e,t,n){this.promise=e,typeof t==`function`&&(this.onFulfilled=t,this.callFulfilled=this.otherCallFulfilled),typeof n==`function`&&(this.onRejected=n,this.callRejected=this.otherCallRejected)}function d(e,t,n){r(function(){var r;try{r=t(n)}catch(t){return a.reject(e,t)}r===e?a.reject(e,TypeError(`Cannot resolve promise with itself`)):a.resolve(e,r)})}function f(e){var t=e&&e.then;if(e&&(typeof e==`object`||typeof e==`function`)&&typeof t==`function`)return function(){t.apply(e,arguments)}}function p(e,t){var n=!1;function r(t){n||(n=!0,a.reject(e,t))}function i(t){n||(n=!0,a.resolve(e,t))}var o=m(function(){t(i,r)});o.status===`error`&&r(o.value)}function m(e,t){var n={};try{n.value=e(t),n.status=`success`}catch(e){n.status=`error`,n.value=e}return n}(t.exports=l).prototype.finally=function(e){if(typeof e!=`function`)return this;var t=this.constructor;return this.then(function(n){return t.resolve(e()).then(function(){return n})},function(n){return t.resolve(e()).then(function(){throw n})})},l.prototype.catch=function(e){return this.then(null,e)},l.prototype.then=function(e,t){if(typeof e!=`function`&&this.state===s||typeof t!=`function`&&this.state===o)return this;var n=new this.constructor(i);return this.state===c?this.queue.push(new u(n,e,t)):d(n,this.state===s?e:t,this.outcome),n},u.prototype.callFulfilled=function(e){a.resolve(this.promise,e)},u.prototype.otherCallFulfilled=function(e){d(this.promise,this.onFulfilled,e)},u.prototype.callRejected=function(e){a.reject(this.promise,e)},u.prototype.otherCallRejected=function(e){d(this.promise,this.onRejected,e)},a.resolve=function(e,t){var n=m(f,t);if(n.status===`error`)return a.reject(e,n.value);var r=n.value;if(r)p(e,r);else{e.state=s,e.outcome=t;for(var i=-1,o=e.queue.length;++i<o;)e.queue[i].callFulfilled(t)}return e},a.reject=function(e,t){e.state=o,e.outcome=t;for(var n=-1,r=e.queue.length;++n<r;)e.queue[n].callRejected(t);return e},l.resolve=function(e){return e instanceof this?e:a.resolve(new this(i),e)},l.reject=function(e){var t=new this(i);return a.reject(t,e)},l.all=function(e){var t=this;if(Object.prototype.toString.call(e)!==`[object Array]`)return this.reject(TypeError(`must be an array`));var n=e.length,r=!1;if(!n)return this.resolve([]);for(var o=Array(n),s=0,c=-1,l=new this(i);++c<n;)u(e[c],c);return l;function u(e,i){t.resolve(e).then(function(e){o[i]=e,++s!==n||r||(r=!0,a.resolve(l,o))},function(e){r||(r=!0,a.reject(l,e))})}},l.race=function(e){var t=this;if(Object.prototype.toString.call(e)!==`[object Array]`)return this.reject(TypeError(`must be an array`));var n=e.length,r=!1;if(!n)return this.resolve([]);for(var o=-1,s=new this(i);++o<n;)c=e[o],t.resolve(c).then(function(e){r||(r=!0,a.resolve(s,e))},function(e){r||(r=!0,a.reject(s,e))});var c;return s}},{immediate:36}],38:[function(e,t,n){var r={};(0,e(`./lib/utils/common`).assign)(r,e(`./lib/deflate`),e(`./lib/inflate`),e(`./lib/zlib/constants`)),t.exports=r},{"./lib/deflate":39,"./lib/inflate":40,"./lib/utils/common":41,"./lib/zlib/constants":44}],39:[function(e,t,n){var r=e(`./zlib/deflate`),i=e(`./utils/common`),a=e(`./utils/strings`),o=e(`./zlib/messages`),s=e(`./zlib/zstream`),c=Object.prototype.toString,l=0,u=-1,d=0,f=8;function p(e){if(!(this instanceof p))return new p(e);this.options=i.assign({level:u,method:f,chunkSize:16384,windowBits:15,memLevel:8,strategy:d,to:``},e||{});var t=this.options;t.raw&&0<t.windowBits?t.windowBits=-t.windowBits:t.gzip&&0<t.windowBits&&t.windowBits<16&&(t.windowBits+=16),this.err=0,this.msg=``,this.ended=!1,this.chunks=[],this.strm=new s,this.strm.avail_out=0;var n=r.deflateInit2(this.strm,t.level,t.method,t.windowBits,t.memLevel,t.strategy);if(n!==l)throw Error(o[n]);if(t.header&&r.deflateSetHeader(this.strm,t.header),t.dictionary){var m=typeof t.dictionary==`string`?a.string2buf(t.dictionary):c.call(t.dictionary)===`[object ArrayBuffer]`?new Uint8Array(t.dictionary):t.dictionary;if((n=r.deflateSetDictionary(this.strm,m))!==l)throw Error(o[n]);this._dict_set=!0}}function m(e,t){var n=new p(t);if(n.push(e,!0),n.err)throw n.msg||o[n.err];return n.result}p.prototype.push=function(e,t){var n,o,s=this.strm,u=this.options.chunkSize;if(this.ended)return!1;o=t===~~t?t:!0===t?4:0,s.input=typeof e==`string`?a.string2buf(e):c.call(e)===`[object ArrayBuffer]`?new Uint8Array(e):e,s.next_in=0,s.avail_in=s.input.length;do{if(s.avail_out===0&&(s.output=new i.Buf8(u),s.next_out=0,s.avail_out=u),(n=r.deflate(s,o))!==1&&n!==l)return this.onEnd(n),!(this.ended=!0);s.avail_out!==0&&(s.avail_in!==0||o!==4&&o!==2)||(this.options.to===`string`?this.onData(a.buf2binstring(i.shrinkBuf(s.output,s.next_out))):this.onData(i.shrinkBuf(s.output,s.next_out)))}while((0<s.avail_in||s.avail_out===0)&&n!==1);return o===4?(n=r.deflateEnd(this.strm),this.onEnd(n),this.ended=!0,n===l):o!==2||(this.onEnd(l),!(s.avail_out=0))},p.prototype.onData=function(e){this.chunks.push(e)},p.prototype.onEnd=function(e){e===l&&(this.result=this.options.to===`string`?this.chunks.join(``):i.flattenChunks(this.chunks)),this.chunks=[],this.err=e,this.msg=this.strm.msg},n.Deflate=p,n.deflate=m,n.deflateRaw=function(e,t){return(t||={}).raw=!0,m(e,t)},n.gzip=function(e,t){return(t||={}).gzip=!0,m(e,t)}},{"./utils/common":41,"./utils/strings":42,"./zlib/deflate":46,"./zlib/messages":51,"./zlib/zstream":53}],40:[function(e,t,n){var r=e(`./zlib/inflate`),i=e(`./utils/common`),a=e(`./utils/strings`),o=e(`./zlib/constants`),s=e(`./zlib/messages`),c=e(`./zlib/zstream`),l=e(`./zlib/gzheader`),u=Object.prototype.toString;function d(e){if(!(this instanceof d))return new d(e);this.options=i.assign({chunkSize:16384,windowBits:0,to:``},e||{});var t=this.options;t.raw&&0<=t.windowBits&&t.windowBits<16&&(t.windowBits=-t.windowBits,t.windowBits===0&&(t.windowBits=-15)),!(0<=t.windowBits&&t.windowBits<16)||e&&e.windowBits||(t.windowBits+=32),15<t.windowBits&&t.windowBits<48&&!(15&t.windowBits)&&(t.windowBits|=15),this.err=0,this.msg=``,this.ended=!1,this.chunks=[],this.strm=new c,this.strm.avail_out=0;var n=r.inflateInit2(this.strm,t.windowBits);if(n!==o.Z_OK)throw Error(s[n]);this.header=new l,r.inflateGetHeader(this.strm,this.header)}function f(e,t){var n=new d(t);if(n.push(e,!0),n.err)throw n.msg||s[n.err];return n.result}d.prototype.push=function(e,t){var n,s,c,l,d,f,p=this.strm,m=this.options.chunkSize,h=this.options.dictionary,g=!1;if(this.ended)return!1;s=t===~~t?t:!0===t?o.Z_FINISH:o.Z_NO_FLUSH,p.input=typeof e==`string`?a.binstring2buf(e):u.call(e)===`[object ArrayBuffer]`?new Uint8Array(e):e,p.next_in=0,p.avail_in=p.input.length;do{if(p.avail_out===0&&(p.output=new i.Buf8(m),p.next_out=0,p.avail_out=m),(n=r.inflate(p,o.Z_NO_FLUSH))===o.Z_NEED_DICT&&h&&(f=typeof h==`string`?a.string2buf(h):u.call(h)===`[object ArrayBuffer]`?new Uint8Array(h):h,n=r.inflateSetDictionary(this.strm,f)),n===o.Z_BUF_ERROR&&!0===g&&(n=o.Z_OK,g=!1),n!==o.Z_STREAM_END&&n!==o.Z_OK)return this.onEnd(n),!(this.ended=!0);p.next_out&&(p.avail_out!==0&&n!==o.Z_STREAM_END&&(p.avail_in!==0||s!==o.Z_FINISH&&s!==o.Z_SYNC_FLUSH)||(this.options.to===`string`?(c=a.utf8border(p.output,p.next_out),l=p.next_out-c,d=a.buf2string(p.output,c),p.next_out=l,p.avail_out=m-l,l&&i.arraySet(p.output,p.output,c,l,0),this.onData(d)):this.onData(i.shrinkBuf(p.output,p.next_out)))),p.avail_in===0&&p.avail_out===0&&(g=!0)}while((0<p.avail_in||p.avail_out===0)&&n!==o.Z_STREAM_END);return n===o.Z_STREAM_END&&(s=o.Z_FINISH),s===o.Z_FINISH?(n=r.inflateEnd(this.strm),this.onEnd(n),this.ended=!0,n===o.Z_OK):s!==o.Z_SYNC_FLUSH||(this.onEnd(o.Z_OK),!(p.avail_out=0))},d.prototype.onData=function(e){this.chunks.push(e)},d.prototype.onEnd=function(e){e===o.Z_OK&&(this.result=this.options.to===`string`?this.chunks.join(``):i.flattenChunks(this.chunks)),this.chunks=[],this.err=e,this.msg=this.strm.msg},n.Inflate=d,n.inflate=f,n.inflateRaw=function(e,t){return(t||={}).raw=!0,f(e,t)},n.ungzip=f},{"./utils/common":41,"./utils/strings":42,"./zlib/constants":44,"./zlib/gzheader":47,"./zlib/inflate":49,"./zlib/messages":51,"./zlib/zstream":53}],41:[function(e,t,n){var r=typeof Uint8Array<`u`&&typeof Uint16Array<`u`&&typeof Int32Array<`u`;n.assign=function(e){for(var t=Array.prototype.slice.call(arguments,1);t.length;){var n=t.shift();if(n){if(typeof n!=`object`)throw TypeError(n+`must be non-object`);for(var r in n)n.hasOwnProperty(r)&&(e[r]=n[r])}}return e},n.shrinkBuf=function(e,t){return e.length===t?e:e.subarray?e.subarray(0,t):(e.length=t,e)};var i={arraySet:function(e,t,n,r,i){if(t.subarray&&e.subarray)e.set(t.subarray(n,n+r),i);else for(var a=0;a<r;a++)e[i+a]=t[n+a]},flattenChunks:function(e){for(var t=r=0,n=e.length,r,i,a,o;t<n;t++)r+=e[t].length;for(o=new Uint8Array(r),t=i=0,n=e.length;t<n;t++)a=e[t],o.set(a,i),i+=a.length;return o}},a={arraySet:function(e,t,n,r,i){for(var a=0;a<r;a++)e[i+a]=t[n+a]},flattenChunks:function(e){return[].concat.apply([],e)}};n.setTyped=function(e){e?(n.Buf8=Uint8Array,n.Buf16=Uint16Array,n.Buf32=Int32Array,n.assign(n,i)):(n.Buf8=Array,n.Buf16=Array,n.Buf32=Array,n.assign(n,a))},n.setTyped(r)},{}],42:[function(e,t,n){var r=e(`./common`),i=!0,a=!0;try{String.fromCharCode.apply(null,[0])}catch{i=!1}try{String.fromCharCode.apply(null,new Uint8Array(1))}catch{a=!1}for(var o=new r.Buf8(256),s=0;s<256;s++)o[s]=252<=s?6:248<=s?5:240<=s?4:224<=s?3:192<=s?2:1;function c(e,t){if(t<65537&&(e.subarray&&a||!e.subarray&&i))return String.fromCharCode.apply(null,r.shrinkBuf(e,t));for(var n=``,o=0;o<t;o++)n+=String.fromCharCode(e[o]);return n}o[254]=o[254]=1,n.string2buf=function(e){var t,n,i,a,o,s=e.length,c=0;for(a=0;a<s;a++)(64512&(n=e.charCodeAt(a)))==55296&&a+1<s&&(64512&(i=e.charCodeAt(a+1)))==56320&&(n=65536+(n-55296<<10)+(i-56320),a++),c+=n<128?1:n<2048?2:n<65536?3:4;for(t=new r.Buf8(c),a=o=0;o<c;a++)(64512&(n=e.charCodeAt(a)))==55296&&a+1<s&&(64512&(i=e.charCodeAt(a+1)))==56320&&(n=65536+(n-55296<<10)+(i-56320),a++),n<128?t[o++]=n:(n<2048?t[o++]=192|n>>>6:(n<65536?t[o++]=224|n>>>12:(t[o++]=240|n>>>18,t[o++]=128|n>>>12&63),t[o++]=128|n>>>6&63),t[o++]=128|63&n);return t},n.buf2binstring=function(e){return c(e,e.length)},n.binstring2buf=function(e){for(var t=new r.Buf8(e.length),n=0,i=t.length;n<i;n++)t[n]=e.charCodeAt(n);return t},n.buf2string=function(e,t){var n,r,i,a,s=t||e.length,l=Array(2*s);for(n=r=0;n<s;)if((i=e[n++])<128)l[r++]=i;else if(4<(a=o[i]))l[r++]=65533,n+=a-1;else{for(i&=a===2?31:a===3?15:7;1<a&&n<s;)i=i<<6|63&e[n++],a--;1<a?l[r++]=65533:i<65536?l[r++]=i:(i-=65536,l[r++]=55296|i>>10&1023,l[r++]=56320|1023&i)}return c(l,r)},n.utf8border=function(e,t){var n;for((t||=e.length)>e.length&&(t=e.length),n=t-1;0<=n&&(192&e[n])==128;)n--;return n<0||n===0?t:n+o[e[n]]>t?n:t}},{"./common":41}],43:[function(e,t,n){t.exports=function(e,t,n,r){for(var i=65535&e,a=e>>>16&65535,o=0;n!==0;){for(n-=o=2e3<n?2e3:n;a=a+(i=i+t[r++]|0)|0,--o;);i%=65521,a%=65521}return i|a<<16}},{}],44:[function(e,t,n){t.exports={Z_NO_FLUSH:0,Z_PARTIAL_FLUSH:1,Z_SYNC_FLUSH:2,Z_FULL_FLUSH:3,Z_FINISH:4,Z_BLOCK:5,Z_TREES:6,Z_OK:0,Z_STREAM_END:1,Z_NEED_DICT:2,Z_ERRNO:-1,Z_STREAM_ERROR:-2,Z_DATA_ERROR:-3,Z_BUF_ERROR:-5,Z_NO_COMPRESSION:0,Z_BEST_SPEED:1,Z_BEST_COMPRESSION:9,Z_DEFAULT_COMPRESSION:-1,Z_FILTERED:1,Z_HUFFMAN_ONLY:2,Z_RLE:3,Z_FIXED:4,Z_DEFAULT_STRATEGY:0,Z_BINARY:0,Z_TEXT:1,Z_UNKNOWN:2,Z_DEFLATED:8}},{}],45:[function(e,t,n){var r=function(){for(var e,t=[],n=0;n<256;n++){e=n;for(var r=0;r<8;r++)e=1&e?0xedb88320^e>>>1:e>>>1;t[n]=e}return t}();t.exports=function(e,t,n,i){var a=r,o=i+n;e^=-1;for(var s=i;s<o;s++)e=e>>>8^a[255&(e^t[s])];return-1^e}},{}],46:[function(e,t,n){var r,i=e(`../utils/common`),a=e(`./trees`),o=e(`./adler32`),s=e(`./crc32`),c=e(`./messages`),l=0,u=4,d=0,f=-2,p=-1,m=4,h=2,g=8,_=9,v=286,y=30,b=19,x=2*v+1,S=15,C=3,w=258,T=w+C+1,E=42,D=113,O=1,k=2,A=3,j=4;function M(e,t){return e.msg=c[t],t}function N(e){return(e<<1)-(4<e?9:0)}function P(e){for(var t=e.length;0<=--t;)e[t]=0}function F(e){var t=e.state,n=t.pending;n>e.avail_out&&(n=e.avail_out),n!==0&&(i.arraySet(e.output,t.pending_buf,t.pending_out,n,e.next_out),e.next_out+=n,t.pending_out+=n,e.total_out+=n,e.avail_out-=n,t.pending-=n,t.pending===0&&(t.pending_out=0))}function I(e,t){a._tr_flush_block(e,0<=e.block_start?e.block_start:-1,e.strstart-e.block_start,t),e.block_start=e.strstart,F(e.strm)}function L(e,t){e.pending_buf[e.pending++]=t}function R(e,t){e.pending_buf[e.pending++]=t>>>8&255,e.pending_buf[e.pending++]=255&t}function z(e,t){var n,r,i=e.max_chain_length,a=e.strstart,o=e.prev_length,s=e.nice_match,c=e.strstart>e.w_size-T?e.strstart-(e.w_size-T):0,l=e.window,u=e.w_mask,d=e.prev,f=e.strstart+w,p=l[a+o-1],m=l[a+o];e.prev_length>=e.good_match&&(i>>=2),s>e.lookahead&&(s=e.lookahead);do if(l[(n=t)+o]===m&&l[n+o-1]===p&&l[n]===l[a]&&l[++n]===l[a+1]){a+=2,n++;do;while(l[++a]===l[++n]&&l[++a]===l[++n]&&l[++a]===l[++n]&&l[++a]===l[++n]&&l[++a]===l[++n]&&l[++a]===l[++n]&&l[++a]===l[++n]&&l[++a]===l[++n]&&a<f);if(r=w-(f-a),a=f-w,o<r){if(e.match_start=t,s<=(o=r))break;p=l[a+o-1],m=l[a+o]}}while((t=d[t&u])>c&&--i!=0);return o<=e.lookahead?o:e.lookahead}function B(e){var t,n,r,a,c,l,u,d,f,p,m=e.w_size;do{if(a=e.window_size-e.lookahead-e.strstart,e.strstart>=m+(m-T)){for(i.arraySet(e.window,e.window,m,m,0),e.match_start-=m,e.strstart-=m,e.block_start-=m,t=n=e.hash_size;r=e.head[--t],e.head[t]=m<=r?r-m:0,--n;);for(t=n=m;r=e.prev[--t],e.prev[t]=m<=r?r-m:0,--n;);a+=m}if(e.strm.avail_in===0)break;if(l=e.strm,u=e.window,d=e.strstart+e.lookahead,f=a,p=void 0,p=l.avail_in,f<p&&(p=f),n=p===0?0:(l.avail_in-=p,i.arraySet(u,l.input,l.next_in,p,d),l.state.wrap===1?l.adler=o(l.adler,u,p,d):l.state.wrap===2&&(l.adler=s(l.adler,u,p,d)),l.next_in+=p,l.total_in+=p,p),e.lookahead+=n,e.lookahead+e.insert>=C)for(c=e.strstart-e.insert,e.ins_h=e.window[c],e.ins_h=(e.ins_h<<e.hash_shift^e.window[c+1])&e.hash_mask;e.insert&&(e.ins_h=(e.ins_h<<e.hash_shift^e.window[c+C-1])&e.hash_mask,e.prev[c&e.w_mask]=e.head[e.ins_h],e.head[e.ins_h]=c,c++,e.insert--,!(e.lookahead+e.insert<C)););}while(e.lookahead<T&&e.strm.avail_in!==0)}function V(e,t){for(var n,r;;){if(e.lookahead<T){if(B(e),e.lookahead<T&&t===l)return O;if(e.lookahead===0)break}if(n=0,e.lookahead>=C&&(e.ins_h=(e.ins_h<<e.hash_shift^e.window[e.strstart+C-1])&e.hash_mask,n=e.prev[e.strstart&e.w_mask]=e.head[e.ins_h],e.head[e.ins_h]=e.strstart),n!==0&&e.strstart-n<=e.w_size-T&&(e.match_length=z(e,n)),e.match_length>=C){if(r=a._tr_tally(e,e.strstart-e.match_start,e.match_length-C),e.lookahead-=e.match_length,e.match_length<=e.max_lazy_match&&e.lookahead>=C){for(e.match_length--;e.strstart++,e.ins_h=(e.ins_h<<e.hash_shift^e.window[e.strstart+C-1])&e.hash_mask,n=e.prev[e.strstart&e.w_mask]=e.head[e.ins_h],e.head[e.ins_h]=e.strstart,--e.match_length!=0;);e.strstart++}else e.strstart+=e.match_length,e.match_length=0,e.ins_h=e.window[e.strstart],e.ins_h=(e.ins_h<<e.hash_shift^e.window[e.strstart+1])&e.hash_mask}else r=a._tr_tally(e,0,e.window[e.strstart]),e.lookahead--,e.strstart++;if(r&&(I(e,!1),e.strm.avail_out===0))return O}return e.insert=e.strstart<C-1?e.strstart:C-1,t===u?(I(e,!0),e.strm.avail_out===0?A:j):e.last_lit&&(I(e,!1),e.strm.avail_out===0)?O:k}function H(e,t){for(var n,r,i;;){if(e.lookahead<T){if(B(e),e.lookahead<T&&t===l)return O;if(e.lookahead===0)break}if(n=0,e.lookahead>=C&&(e.ins_h=(e.ins_h<<e.hash_shift^e.window[e.strstart+C-1])&e.hash_mask,n=e.prev[e.strstart&e.w_mask]=e.head[e.ins_h],e.head[e.ins_h]=e.strstart),e.prev_length=e.match_length,e.prev_match=e.match_start,e.match_length=C-1,n!==0&&e.prev_length<e.max_lazy_match&&e.strstart-n<=e.w_size-T&&(e.match_length=z(e,n),e.match_length<=5&&(e.strategy===1||e.match_length===C&&4096<e.strstart-e.match_start)&&(e.match_length=C-1)),e.prev_length>=C&&e.match_length<=e.prev_length){for(i=e.strstart+e.lookahead-C,r=a._tr_tally(e,e.strstart-1-e.prev_match,e.prev_length-C),e.lookahead-=e.prev_length-1,e.prev_length-=2;++e.strstart<=i&&(e.ins_h=(e.ins_h<<e.hash_shift^e.window[e.strstart+C-1])&e.hash_mask,n=e.prev[e.strstart&e.w_mask]=e.head[e.ins_h],e.head[e.ins_h]=e.strstart),--e.prev_length!=0;);if(e.match_available=0,e.match_length=C-1,e.strstart++,r&&(I(e,!1),e.strm.avail_out===0))return O}else if(e.match_available){if((r=a._tr_tally(e,0,e.window[e.strstart-1]))&&I(e,!1),e.strstart++,e.lookahead--,e.strm.avail_out===0)return O}else e.match_available=1,e.strstart++,e.lookahead--}return e.match_available&&=(r=a._tr_tally(e,0,e.window[e.strstart-1]),0),e.insert=e.strstart<C-1?e.strstart:C-1,t===u?(I(e,!0),e.strm.avail_out===0?A:j):e.last_lit&&(I(e,!1),e.strm.avail_out===0)?O:k}function U(e,t,n,r,i){this.good_length=e,this.max_lazy=t,this.nice_length=n,this.max_chain=r,this.func=i}function W(){this.strm=null,this.status=0,this.pending_buf=null,this.pending_buf_size=0,this.pending_out=0,this.pending=0,this.wrap=0,this.gzhead=null,this.gzindex=0,this.method=g,this.last_flush=-1,this.w_size=0,this.w_bits=0,this.w_mask=0,this.window=null,this.window_size=0,this.prev=null,this.head=null,this.ins_h=0,this.hash_size=0,this.hash_bits=0,this.hash_mask=0,this.hash_shift=0,this.block_start=0,this.match_length=0,this.prev_match=0,this.match_available=0,this.strstart=0,this.match_start=0,this.lookahead=0,this.prev_length=0,this.max_chain_length=0,this.max_lazy_match=0,this.level=0,this.strategy=0,this.good_match=0,this.nice_match=0,this.dyn_ltree=new i.Buf16(2*x),this.dyn_dtree=new i.Buf16(2*(2*y+1)),this.bl_tree=new i.Buf16(2*(2*b+1)),P(this.dyn_ltree),P(this.dyn_dtree),P(this.bl_tree),this.l_desc=null,this.d_desc=null,this.bl_desc=null,this.bl_count=new i.Buf16(S+1),this.heap=new i.Buf16(2*v+1),P(this.heap),this.heap_len=0,this.heap_max=0,this.depth=new i.Buf16(2*v+1),P(this.depth),this.l_buf=0,this.lit_bufsize=0,this.last_lit=0,this.d_buf=0,this.opt_len=0,this.static_len=0,this.matches=0,this.insert=0,this.bi_buf=0,this.bi_valid=0}function G(e){var t;return e&&e.state?(e.total_in=e.total_out=0,e.data_type=h,(t=e.state).pending=0,t.pending_out=0,t.wrap<0&&(t.wrap=-t.wrap),t.status=t.wrap?E:D,e.adler=t.wrap===2?0:1,t.last_flush=l,a._tr_init(t),d):M(e,f)}function K(e){var t=G(e);return t===d&&function(e){e.window_size=2*e.w_size,P(e.head),e.max_lazy_match=r[e.level].max_lazy,e.good_match=r[e.level].good_length,e.nice_match=r[e.level].nice_length,e.max_chain_length=r[e.level].max_chain,e.strstart=0,e.block_start=0,e.lookahead=0,e.insert=0,e.match_length=e.prev_length=C-1,e.match_available=0,e.ins_h=0}(e.state),t}function q(e,t,n,r,a,o){if(!e)return f;var s=1;if(t===p&&(t=6),r<0?(s=0,r=-r):15<r&&(s=2,r-=16),a<1||_<a||n!==g||r<8||15<r||t<0||9<t||o<0||m<o)return M(e,f);r===8&&(r=9);var c=new W;return(e.state=c).strm=e,c.wrap=s,c.gzhead=null,c.w_bits=r,c.w_size=1<<c.w_bits,c.w_mask=c.w_size-1,c.hash_bits=a+7,c.hash_size=1<<c.hash_bits,c.hash_mask=c.hash_size-1,c.hash_shift=~~((c.hash_bits+C-1)/C),c.window=new i.Buf8(2*c.w_size),c.head=new i.Buf16(c.hash_size),c.prev=new i.Buf16(c.w_size),c.lit_bufsize=1<<a+6,c.pending_buf_size=4*c.lit_bufsize,c.pending_buf=new i.Buf8(c.pending_buf_size),c.d_buf=+c.lit_bufsize,c.l_buf=3*c.lit_bufsize,c.level=t,c.strategy=o,c.method=n,K(e)}r=[new U(0,0,0,0,function(e,t){var n=65535;for(n>e.pending_buf_size-5&&(n=e.pending_buf_size-5);;){if(e.lookahead<=1){if(B(e),e.lookahead===0&&t===l)return O;if(e.lookahead===0)break}e.strstart+=e.lookahead,e.lookahead=0;var r=e.block_start+n;if((e.strstart===0||e.strstart>=r)&&(e.lookahead=e.strstart-r,e.strstart=r,I(e,!1),e.strm.avail_out===0)||e.strstart-e.block_start>=e.w_size-T&&(I(e,!1),e.strm.avail_out===0))return O}return e.insert=0,t===u?(I(e,!0),e.strm.avail_out===0?A:j):(e.strstart>e.block_start&&(I(e,!1),e.strm.avail_out),O)}),new U(4,4,8,4,V),new U(4,5,16,8,V),new U(4,6,32,32,V),new U(4,4,16,16,H),new U(8,16,32,32,H),new U(8,16,128,128,H),new U(8,32,128,256,H),new U(32,128,258,1024,H),new U(32,258,258,4096,H)],n.deflateInit=function(e,t){return q(e,t,g,15,8,0)},n.deflateInit2=q,n.deflateReset=K,n.deflateResetKeep=G,n.deflateSetHeader=function(e,t){return e&&e.state&&e.state.wrap===2?(e.state.gzhead=t,d):f},n.deflate=function(e,t){var n,i,o,c;if(!e||!e.state||5<t||t<0)return e?M(e,f):f;if(i=e.state,!e.output||!e.input&&e.avail_in!==0||i.status===666&&t!==u)return M(e,e.avail_out===0?-5:f);if(i.strm=e,n=i.last_flush,i.last_flush=t,i.status===E){if(i.wrap===2)e.adler=0,L(i,31),L(i,139),L(i,8),i.gzhead?(L(i,+!!i.gzhead.text+(i.gzhead.hcrc?2:0)+(i.gzhead.extra?4:0)+(i.gzhead.name?8:0)+(i.gzhead.comment?16:0)),L(i,255&i.gzhead.time),L(i,i.gzhead.time>>8&255),L(i,i.gzhead.time>>16&255),L(i,i.gzhead.time>>24&255),L(i,i.level===9?2:2<=i.strategy||i.level<2?4:0),L(i,255&i.gzhead.os),i.gzhead.extra&&i.gzhead.extra.length&&(L(i,255&i.gzhead.extra.length),L(i,i.gzhead.extra.length>>8&255)),i.gzhead.hcrc&&(e.adler=s(e.adler,i.pending_buf,i.pending,0)),i.gzindex=0,i.status=69):(L(i,0),L(i,0),L(i,0),L(i,0),L(i,0),L(i,i.level===9?2:2<=i.strategy||i.level<2?4:0),L(i,3),i.status=D);else{var p=g+(i.w_bits-8<<4)<<8;p|=(2<=i.strategy||i.level<2?0:i.level<6?1:i.level===6?2:3)<<6,i.strstart!==0&&(p|=32),p+=31-p%31,i.status=D,R(i,p),i.strstart!==0&&(R(i,e.adler>>>16),R(i,65535&e.adler)),e.adler=1}}if(i.status===69){if(i.gzhead.extra){for(o=i.pending;i.gzindex<(65535&i.gzhead.extra.length)&&(i.pending!==i.pending_buf_size||(i.gzhead.hcrc&&i.pending>o&&(e.adler=s(e.adler,i.pending_buf,i.pending-o,o)),F(e),o=i.pending,i.pending!==i.pending_buf_size));)L(i,255&i.gzhead.extra[i.gzindex]),i.gzindex++;i.gzhead.hcrc&&i.pending>o&&(e.adler=s(e.adler,i.pending_buf,i.pending-o,o)),i.gzindex===i.gzhead.extra.length&&(i.gzindex=0,i.status=73)}else i.status=73}if(i.status===73){if(i.gzhead.name){o=i.pending;do{if(i.pending===i.pending_buf_size&&(i.gzhead.hcrc&&i.pending>o&&(e.adler=s(e.adler,i.pending_buf,i.pending-o,o)),F(e),o=i.pending,i.pending===i.pending_buf_size)){c=1;break}c=i.gzindex<i.gzhead.name.length?255&i.gzhead.name.charCodeAt(i.gzindex++):0,L(i,c)}while(c!==0);i.gzhead.hcrc&&i.pending>o&&(e.adler=s(e.adler,i.pending_buf,i.pending-o,o)),c===0&&(i.gzindex=0,i.status=91)}else i.status=91}if(i.status===91){if(i.gzhead.comment){o=i.pending;do{if(i.pending===i.pending_buf_size&&(i.gzhead.hcrc&&i.pending>o&&(e.adler=s(e.adler,i.pending_buf,i.pending-o,o)),F(e),o=i.pending,i.pending===i.pending_buf_size)){c=1;break}c=i.gzindex<i.gzhead.comment.length?255&i.gzhead.comment.charCodeAt(i.gzindex++):0,L(i,c)}while(c!==0);i.gzhead.hcrc&&i.pending>o&&(e.adler=s(e.adler,i.pending_buf,i.pending-o,o)),c===0&&(i.status=103)}else i.status=103}if(i.status===103&&(i.gzhead.hcrc?(i.pending+2>i.pending_buf_size&&F(e),i.pending+2<=i.pending_buf_size&&(L(i,255&e.adler),L(i,e.adler>>8&255),e.adler=0,i.status=D)):i.status=D),i.pending!==0){if(F(e),e.avail_out===0)return i.last_flush=-1,d}else if(e.avail_in===0&&N(t)<=N(n)&&t!==u)return M(e,-5);if(i.status===666&&e.avail_in!==0)return M(e,-5);if(e.avail_in!==0||i.lookahead!==0||t!==l&&i.status!==666){var m=i.strategy===2?function(e,t){for(var n;;){if(e.lookahead===0&&(B(e),e.lookahead===0)){if(t===l)return O;break}if(e.match_length=0,n=a._tr_tally(e,0,e.window[e.strstart]),e.lookahead--,e.strstart++,n&&(I(e,!1),e.strm.avail_out===0))return O}return e.insert=0,t===u?(I(e,!0),e.strm.avail_out===0?A:j):e.last_lit&&(I(e,!1),e.strm.avail_out===0)?O:k}(i,t):i.strategy===3?function(e,t){for(var n,r,i,o,s=e.window;;){if(e.lookahead<=w){if(B(e),e.lookahead<=w&&t===l)return O;if(e.lookahead===0)break}if(e.match_length=0,e.lookahead>=C&&0<e.strstart&&(r=s[i=e.strstart-1])===s[++i]&&r===s[++i]&&r===s[++i]){o=e.strstart+w;do;while(r===s[++i]&&r===s[++i]&&r===s[++i]&&r===s[++i]&&r===s[++i]&&r===s[++i]&&r===s[++i]&&r===s[++i]&&i<o);e.match_length=w-(o-i),e.match_length>e.lookahead&&(e.match_length=e.lookahead)}if(e.match_length>=C?(n=a._tr_tally(e,1,e.match_length-C),e.lookahead-=e.match_length,e.strstart+=e.match_length,e.match_length=0):(n=a._tr_tally(e,0,e.window[e.strstart]),e.lookahead--,e.strstart++),n&&(I(e,!1),e.strm.avail_out===0))return O}return e.insert=0,t===u?(I(e,!0),e.strm.avail_out===0?A:j):e.last_lit&&(I(e,!1),e.strm.avail_out===0)?O:k}(i,t):r[i.level].func(i,t);if(m!==A&&m!==j||(i.status=666),m===O||m===A)return e.avail_out===0&&(i.last_flush=-1),d;if(m===k&&(t===1?a._tr_align(i):t!==5&&(a._tr_stored_block(i,0,0,!1),t===3&&(P(i.head),i.lookahead===0&&(i.strstart=0,i.block_start=0,i.insert=0))),F(e),e.avail_out===0))return i.last_flush=-1,d}return t===u?i.wrap<=0?1:(i.wrap===2?(L(i,255&e.adler),L(i,e.adler>>8&255),L(i,e.adler>>16&255),L(i,e.adler>>24&255),L(i,255&e.total_in),L(i,e.total_in>>8&255),L(i,e.total_in>>16&255),L(i,e.total_in>>24&255)):(R(i,e.adler>>>16),R(i,65535&e.adler)),F(e),0<i.wrap&&(i.wrap=-i.wrap),i.pending===0?1:d):d},n.deflateEnd=function(e){var t;return e&&e.state?(t=e.state.status)!==E&&t!==69&&t!==73&&t!==91&&t!==103&&t!==D&&t!==666?M(e,f):(e.state=null,t===D?M(e,-3):d):f},n.deflateSetDictionary=function(e,t){var n,r,a,s,c,l,u,p,m=t.length;if(!e||!e.state||(s=(n=e.state).wrap)===2||s===1&&n.status!==E||n.lookahead)return f;for(s===1&&(e.adler=o(e.adler,t,m,0)),n.wrap=0,m>=n.w_size&&(s===0&&(P(n.head),n.strstart=0,n.block_start=0,n.insert=0),p=new i.Buf8(n.w_size),i.arraySet(p,t,m-n.w_size,n.w_size,0),t=p,m=n.w_size),c=e.avail_in,l=e.next_in,u=e.input,e.avail_in=m,e.next_in=0,e.input=t,B(n);n.lookahead>=C;){for(r=n.strstart,a=n.lookahead-(C-1);n.ins_h=(n.ins_h<<n.hash_shift^n.window[r+C-1])&n.hash_mask,n.prev[r&n.w_mask]=n.head[n.ins_h],n.head[n.ins_h]=r,r++,--a;);n.strstart=r,n.lookahead=C-1,B(n)}return n.strstart+=n.lookahead,n.block_start=n.strstart,n.insert=n.lookahead,n.lookahead=0,n.match_length=n.prev_length=C-1,n.match_available=0,e.next_in=l,e.input=u,e.avail_in=c,n.wrap=s,d},n.deflateInfo=`pako deflate (from Nodeca project)`},{"../utils/common":41,"./adler32":43,"./crc32":45,"./messages":51,"./trees":52}],47:[function(e,t,n){t.exports=function(){this.text=0,this.time=0,this.xflags=0,this.os=0,this.extra=null,this.extra_len=0,this.name=``,this.comment=``,this.hcrc=0,this.done=!1}},{}],48:[function(e,t,n){t.exports=function(e,t){var n=e.state,r=e.next_in,i,a,o,s,c,l,u,d,f,p,m,h,g,_,v,y,b,x,S,C,w,T=e.input,E;i=r+(e.avail_in-5),a=e.next_out,E=e.output,o=a-(t-e.avail_out),s=a+(e.avail_out-257),c=n.dmax,l=n.wsize,u=n.whave,d=n.wnext,f=n.window,p=n.hold,m=n.bits,h=n.lencode,g=n.distcode,_=(1<<n.lenbits)-1,v=(1<<n.distbits)-1;e:do for(m<15&&(p+=T[r++]<<m,m+=8,p+=T[r++]<<m,m+=8),y=h[p&_];;){if(p>>>=b=y>>>24,m-=b,(b=y>>>16&255)==0)E[a++]=65535&y;else{if(!(16&b)){if(!(64&b)){y=h[(65535&y)+(p&(1<<b)-1)];continue}if(32&b){n.mode=12;break e}e.msg=`invalid literal/length code`,n.mode=30;break e}for(x=65535&y,(b&=15)&&(m<b&&(p+=T[r++]<<m,m+=8),x+=p&(1<<b)-1,p>>>=b,m-=b),m<15&&(p+=T[r++]<<m,m+=8,p+=T[r++]<<m,m+=8),y=g[p&v];;){if(p>>>=b=y>>>24,m-=b,!(16&(b=y>>>16&255))){if(!(64&b)){y=g[(65535&y)+(p&(1<<b)-1)];continue}e.msg=`invalid distance code`,n.mode=30;break e}if(S=65535&y,m<(b&=15)&&(p+=T[r++]<<m,(m+=8)<b&&(p+=T[r++]<<m,m+=8)),c<(S+=p&(1<<b)-1)){e.msg=`invalid distance too far back`,n.mode=30;break e}if(p>>>=b,m-=b,(b=a-o)<S){if(u<(b=S-b)&&n.sane){e.msg=`invalid distance too far back`,n.mode=30;break e}if(w=f,(C=0)===d){if(C+=l-b,b<x){for(x-=b;E[a++]=f[C++],--b;);C=a-S,w=E}}else if(d<b){if(C+=l+d-b,(b-=d)<x){for(x-=b;E[a++]=f[C++],--b;);if(C=0,d<x){for(x-=b=d;E[a++]=f[C++],--b;);C=a-S,w=E}}}else if(C+=d-b,b<x){for(x-=b;E[a++]=f[C++],--b;);C=a-S,w=E}for(;2<x;)E[a++]=w[C++],E[a++]=w[C++],E[a++]=w[C++],x-=3;x&&(E[a++]=w[C++],1<x&&(E[a++]=w[C++]))}else{for(C=a-S;E[a++]=E[C++],E[a++]=E[C++],E[a++]=E[C++],2<(x-=3););x&&(E[a++]=E[C++],1<x&&(E[a++]=E[C++]))}break}}break}while(r<i&&a<s);r-=x=m>>3,p&=(1<<(m-=x<<3))-1,e.next_in=r,e.next_out=a,e.avail_in=r<i?i-r+5:5-(r-i),e.avail_out=a<s?s-a+257:257-(a-s),n.hold=p,n.bits=m}},{}],49:[function(e,t,n){var r=e(`../utils/common`),i=e(`./adler32`),a=e(`./crc32`),o=e(`./inffast`),s=e(`./inftrees`),c=1,l=2,u=0,d=-2,f=1,p=852,m=592;function h(e){return(e>>>24&255)+(e>>>8&65280)+((65280&e)<<8)+((255&e)<<24)}function g(){this.mode=0,this.last=!1,this.wrap=0,this.havedict=!1,this.flags=0,this.dmax=0,this.check=0,this.total=0,this.head=null,this.wbits=0,this.wsize=0,this.whave=0,this.wnext=0,this.window=null,this.hold=0,this.bits=0,this.length=0,this.offset=0,this.extra=0,this.lencode=null,this.distcode=null,this.lenbits=0,this.distbits=0,this.ncode=0,this.nlen=0,this.ndist=0,this.have=0,this.next=null,this.lens=new r.Buf16(320),this.work=new r.Buf16(288),this.lendyn=null,this.distdyn=null,this.sane=0,this.back=0,this.was=0}function _(e){var t;return e&&e.state?(t=e.state,e.total_in=e.total_out=t.total=0,e.msg=``,t.wrap&&(e.adler=1&t.wrap),t.mode=f,t.last=0,t.havedict=0,t.dmax=32768,t.head=null,t.hold=0,t.bits=0,t.lencode=t.lendyn=new r.Buf32(p),t.distcode=t.distdyn=new r.Buf32(m),t.sane=1,t.back=-1,u):d}function v(e){var t;return e&&e.state?((t=e.state).wsize=0,t.whave=0,t.wnext=0,_(e)):d}function y(e,t){var n,r;return e&&e.state?(r=e.state,t<0?(n=0,t=-t):(n=1+(t>>4),t<48&&(t&=15)),t&&(t<8||15<t)?d:(r.window!==null&&r.wbits!==t&&(r.window=null),r.wrap=n,r.wbits=t,v(e))):d}function b(e,t){var n,r;return e?(r=new g,(e.state=r).window=null,(n=y(e,t))!==u&&(e.state=null),n):d}var x,S,C=!0;function w(e){if(C){var t;for(x=new r.Buf32(512),S=new r.Buf32(32),t=0;t<144;)e.lens[t++]=8;for(;t<256;)e.lens[t++]=9;for(;t<280;)e.lens[t++]=7;for(;t<288;)e.lens[t++]=8;for(s(c,e.lens,0,288,x,0,e.work,{bits:9}),t=0;t<32;)e.lens[t++]=5;s(l,e.lens,0,32,S,0,e.work,{bits:5}),C=!1}e.lencode=x,e.lenbits=9,e.distcode=S,e.distbits=5}function T(e,t,n,i){var a,o=e.state;return o.window===null&&(o.wsize=1<<o.wbits,o.wnext=0,o.whave=0,o.window=new r.Buf8(o.wsize)),i>=o.wsize?(r.arraySet(o.window,t,n-o.wsize,o.wsize,0),o.wnext=0,o.whave=o.wsize):(i<(a=o.wsize-o.wnext)&&(a=i),r.arraySet(o.window,t,n-i,a,o.wnext),(i-=a)?(r.arraySet(o.window,t,n-i,i,0),o.wnext=i,o.whave=o.wsize):(o.wnext+=a,o.wnext===o.wsize&&(o.wnext=0),o.whave<o.wsize&&(o.whave+=a))),0}n.inflateReset=v,n.inflateReset2=y,n.inflateResetKeep=_,n.inflateInit=function(e){return b(e,15)},n.inflateInit2=b,n.inflate=function(e,t){var n,p,m,g,_,v,y,b,x,S,C,E,D,O,k,A,j,M,N,P,F,I,L,R,z=0,B=new r.Buf8(4),V=[16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15];if(!e||!e.state||!e.output||!e.input&&e.avail_in!==0)return d;(n=e.state).mode===12&&(n.mode=13),_=e.next_out,m=e.output,y=e.avail_out,g=e.next_in,p=e.input,v=e.avail_in,b=n.hold,x=n.bits,S=v,C=y,I=u;e:for(;;)switch(n.mode){case f:if(n.wrap===0){n.mode=13;break}for(;x<16;){if(v===0)break e;v--,b+=p[g++]<<x,x+=8}if(2&n.wrap&&b===35615){B[n.check=0]=255&b,B[1]=b>>>8&255,n.check=a(n.check,B,2,0),x=b=0,n.mode=2;break}if(n.flags=0,n.head&&(n.head.done=!1),!(1&n.wrap)||(((255&b)<<8)+(b>>8))%31){e.msg=`incorrect header check`,n.mode=30;break}if((15&b)!=8){e.msg=`unknown compression method`,n.mode=30;break}if(x-=4,F=8+(15&(b>>>=4)),n.wbits===0)n.wbits=F;else if(F>n.wbits){e.msg=`invalid window size`,n.mode=30;break}n.dmax=1<<F,e.adler=n.check=1,n.mode=512&b?10:12,x=b=0;break;case 2:for(;x<16;){if(v===0)break e;v--,b+=p[g++]<<x,x+=8}if(n.flags=b,(255&n.flags)!=8){e.msg=`unknown compression method`,n.mode=30;break}if(57344&n.flags){e.msg=`unknown header flags set`,n.mode=30;break}n.head&&(n.head.text=b>>8&1),512&n.flags&&(B[0]=255&b,B[1]=b>>>8&255,n.check=a(n.check,B,2,0)),x=b=0,n.mode=3;case 3:for(;x<32;){if(v===0)break e;v--,b+=p[g++]<<x,x+=8}n.head&&(n.head.time=b),512&n.flags&&(B[0]=255&b,B[1]=b>>>8&255,B[2]=b>>>16&255,B[3]=b>>>24&255,n.check=a(n.check,B,4,0)),x=b=0,n.mode=4;case 4:for(;x<16;){if(v===0)break e;v--,b+=p[g++]<<x,x+=8}n.head&&(n.head.xflags=255&b,n.head.os=b>>8),512&n.flags&&(B[0]=255&b,B[1]=b>>>8&255,n.check=a(n.check,B,2,0)),x=b=0,n.mode=5;case 5:if(1024&n.flags){for(;x<16;){if(v===0)break e;v--,b+=p[g++]<<x,x+=8}n.length=b,n.head&&(n.head.extra_len=b),512&n.flags&&(B[0]=255&b,B[1]=b>>>8&255,n.check=a(n.check,B,2,0)),x=b=0}else n.head&&(n.head.extra=null);n.mode=6;case 6:if(1024&n.flags&&(v<(E=n.length)&&(E=v),E&&(n.head&&(F=n.head.extra_len-n.length,n.head.extra||(n.head.extra=Array(n.head.extra_len)),r.arraySet(n.head.extra,p,g,E,F)),512&n.flags&&(n.check=a(n.check,p,E,g)),v-=E,g+=E,n.length-=E),n.length))break e;n.length=0,n.mode=7;case 7:if(2048&n.flags){if(v===0)break e;for(E=0;F=p[g+E++],n.head&&F&&n.length<65536&&(n.head.name+=String.fromCharCode(F)),F&&E<v;);if(512&n.flags&&(n.check=a(n.check,p,E,g)),v-=E,g+=E,F)break e}else n.head&&(n.head.name=null);n.length=0,n.mode=8;case 8:if(4096&n.flags){if(v===0)break e;for(E=0;F=p[g+E++],n.head&&F&&n.length<65536&&(n.head.comment+=String.fromCharCode(F)),F&&E<v;);if(512&n.flags&&(n.check=a(n.check,p,E,g)),v-=E,g+=E,F)break e}else n.head&&(n.head.comment=null);n.mode=9;case 9:if(512&n.flags){for(;x<16;){if(v===0)break e;v--,b+=p[g++]<<x,x+=8}if(b!==(65535&n.check)){e.msg=`header crc mismatch`,n.mode=30;break}x=b=0}n.head&&(n.head.hcrc=n.flags>>9&1,n.head.done=!0),e.adler=n.check=0,n.mode=12;break;case 10:for(;x<32;){if(v===0)break e;v--,b+=p[g++]<<x,x+=8}e.adler=n.check=h(b),x=b=0,n.mode=11;case 11:if(n.havedict===0)return e.next_out=_,e.avail_out=y,e.next_in=g,e.avail_in=v,n.hold=b,n.bits=x,2;e.adler=n.check=1,n.mode=12;case 12:if(t===5||t===6)break e;case 13:if(n.last){b>>>=7&x,x-=7&x,n.mode=27;break}for(;x<3;){if(v===0)break e;v--,b+=p[g++]<<x,x+=8}switch(n.last=1&b,--x,3&(b>>>=1)){case 0:n.mode=14;break;case 1:if(w(n),n.mode=20,t!==6)break;b>>>=2,x-=2;break e;case 2:n.mode=17;break;case 3:e.msg=`invalid block type`,n.mode=30}b>>>=2,x-=2;break;case 14:for(b>>>=7&x,x-=7&x;x<32;){if(v===0)break e;v--,b+=p[g++]<<x,x+=8}if((65535&b)!=(b>>>16^65535)){e.msg=`invalid stored block lengths`,n.mode=30;break}if(n.length=65535&b,x=b=0,n.mode=15,t===6)break e;case 15:n.mode=16;case 16:if(E=n.length){if(v<E&&(E=v),y<E&&(E=y),E===0)break e;r.arraySet(m,p,g,E,_),v-=E,g+=E,y-=E,_+=E,n.length-=E;break}n.mode=12;break;case 17:for(;x<14;){if(v===0)break e;v--,b+=p[g++]<<x,x+=8}if(n.nlen=257+(31&b),b>>>=5,x-=5,n.ndist=1+(31&b),b>>>=5,x-=5,n.ncode=4+(15&b),b>>>=4,x-=4,286<n.nlen||30<n.ndist){e.msg=`too many length or distance symbols`,n.mode=30;break}n.have=0,n.mode=18;case 18:for(;n.have<n.ncode;){for(;x<3;){if(v===0)break e;v--,b+=p[g++]<<x,x+=8}n.lens[V[n.have++]]=7&b,b>>>=3,x-=3}for(;n.have<19;)n.lens[V[n.have++]]=0;if(n.lencode=n.lendyn,n.lenbits=7,L={bits:n.lenbits},I=s(0,n.lens,0,19,n.lencode,0,n.work,L),n.lenbits=L.bits,I){e.msg=`invalid code lengths set`,n.mode=30;break}n.have=0,n.mode=19;case 19:for(;n.have<n.nlen+n.ndist;){for(;A=(z=n.lencode[b&(1<<n.lenbits)-1])>>>16&255,j=65535&z,!((k=z>>>24)<=x);){if(v===0)break e;v--,b+=p[g++]<<x,x+=8}if(j<16)b>>>=k,x-=k,n.lens[n.have++]=j;else{if(j===16){for(R=k+2;x<R;){if(v===0)break e;v--,b+=p[g++]<<x,x+=8}if(b>>>=k,x-=k,n.have===0){e.msg=`invalid bit length repeat`,n.mode=30;break}F=n.lens[n.have-1],E=3+(3&b),b>>>=2,x-=2}else if(j===17){for(R=k+3;x<R;){if(v===0)break e;v--,b+=p[g++]<<x,x+=8}x-=k,F=0,E=3+(7&(b>>>=k)),b>>>=3,x-=3}else{for(R=k+7;x<R;){if(v===0)break e;v--,b+=p[g++]<<x,x+=8}x-=k,F=0,E=11+(127&(b>>>=k)),b>>>=7,x-=7}if(n.have+E>n.nlen+n.ndist){e.msg=`invalid bit length repeat`,n.mode=30;break}for(;E--;)n.lens[n.have++]=F}}if(n.mode===30)break;if(n.lens[256]===0){e.msg=`invalid code -- missing end-of-block`,n.mode=30;break}if(n.lenbits=9,L={bits:n.lenbits},I=s(c,n.lens,0,n.nlen,n.lencode,0,n.work,L),n.lenbits=L.bits,I){e.msg=`invalid literal/lengths set`,n.mode=30;break}if(n.distbits=6,n.distcode=n.distdyn,L={bits:n.distbits},I=s(l,n.lens,n.nlen,n.ndist,n.distcode,0,n.work,L),n.distbits=L.bits,I){e.msg=`invalid distances set`,n.mode=30;break}if(n.mode=20,t===6)break e;case 20:n.mode=21;case 21:if(6<=v&&258<=y){e.next_out=_,e.avail_out=y,e.next_in=g,e.avail_in=v,n.hold=b,n.bits=x,o(e,C),_=e.next_out,m=e.output,y=e.avail_out,g=e.next_in,p=e.input,v=e.avail_in,b=n.hold,x=n.bits,n.mode===12&&(n.back=-1);break}for(n.back=0;A=(z=n.lencode[b&(1<<n.lenbits)-1])>>>16&255,j=65535&z,!((k=z>>>24)<=x);){if(v===0)break e;v--,b+=p[g++]<<x,x+=8}if(A&&!(240&A)){for(M=k,N=A,P=j;A=(z=n.lencode[P+((b&(1<<M+N)-1)>>M)])>>>16&255,j=65535&z,!(M+(k=z>>>24)<=x);){if(v===0)break e;v--,b+=p[g++]<<x,x+=8}b>>>=M,x-=M,n.back+=M}if(b>>>=k,x-=k,n.back+=k,n.length=j,A===0){n.mode=26;break}if(32&A){n.back=-1,n.mode=12;break}if(64&A){e.msg=`invalid literal/length code`,n.mode=30;break}n.extra=15&A,n.mode=22;case 22:if(n.extra){for(R=n.extra;x<R;){if(v===0)break e;v--,b+=p[g++]<<x,x+=8}n.length+=b&(1<<n.extra)-1,b>>>=n.extra,x-=n.extra,n.back+=n.extra}n.was=n.length,n.mode=23;case 23:for(;A=(z=n.distcode[b&(1<<n.distbits)-1])>>>16&255,j=65535&z,!((k=z>>>24)<=x);){if(v===0)break e;v--,b+=p[g++]<<x,x+=8}if(!(240&A)){for(M=k,N=A,P=j;A=(z=n.distcode[P+((b&(1<<M+N)-1)>>M)])>>>16&255,j=65535&z,!(M+(k=z>>>24)<=x);){if(v===0)break e;v--,b+=p[g++]<<x,x+=8}b>>>=M,x-=M,n.back+=M}if(b>>>=k,x-=k,n.back+=k,64&A){e.msg=`invalid distance code`,n.mode=30;break}n.offset=j,n.extra=15&A,n.mode=24;case 24:if(n.extra){for(R=n.extra;x<R;){if(v===0)break e;v--,b+=p[g++]<<x,x+=8}n.offset+=b&(1<<n.extra)-1,b>>>=n.extra,x-=n.extra,n.back+=n.extra}if(n.offset>n.dmax){e.msg=`invalid distance too far back`,n.mode=30;break}n.mode=25;case 25:if(y===0)break e;if(E=C-y,n.offset>E){if((E=n.offset-E)>n.whave&&n.sane){e.msg=`invalid distance too far back`,n.mode=30;break}D=E>n.wnext?(E-=n.wnext,n.wsize-E):n.wnext-E,E>n.length&&(E=n.length),O=n.window}else O=m,D=_-n.offset,E=n.length;for(y<E&&(E=y),y-=E,n.length-=E;m[_++]=O[D++],--E;);n.length===0&&(n.mode=21);break;case 26:if(y===0)break e;m[_++]=n.length,y--,n.mode=21;break;case 27:if(n.wrap){for(;x<32;){if(v===0)break e;v--,b|=p[g++]<<x,x+=8}if(C-=y,e.total_out+=C,n.total+=C,C&&(e.adler=n.check=n.flags?a(n.check,m,C,_-C):i(n.check,m,C,_-C)),C=y,(n.flags?b:h(b))!==n.check){e.msg=`incorrect data check`,n.mode=30;break}x=b=0}n.mode=28;case 28:if(n.wrap&&n.flags){for(;x<32;){if(v===0)break e;v--,b+=p[g++]<<x,x+=8}if(b!==(0|n.total)){e.msg=`incorrect length check`,n.mode=30;break}x=b=0}n.mode=29;case 29:I=1;break e;case 30:I=-3;break e;case 31:return-4;default:return d}return e.next_out=_,e.avail_out=y,e.next_in=g,e.avail_in=v,n.hold=b,n.bits=x,(n.wsize||C!==e.avail_out&&n.mode<30&&(n.mode<27||t!==4))&&T(e,e.output,e.next_out,C-e.avail_out)?(n.mode=31,-4):(S-=e.avail_in,C-=e.avail_out,e.total_in+=S,e.total_out+=C,n.total+=C,n.wrap&&C&&(e.adler=n.check=n.flags?a(n.check,m,C,e.next_out-C):i(n.check,m,C,e.next_out-C)),e.data_type=n.bits+(n.last?64:0)+(n.mode===12?128:0)+(n.mode===20||n.mode===15?256:0),(S==0&&C===0||t===4)&&I===u&&(I=-5),I)},n.inflateEnd=function(e){if(!e||!e.state)return d;var t=e.state;return t.window&&=null,e.state=null,u},n.inflateGetHeader=function(e,t){var n;return e&&e.state&&2&(n=e.state).wrap?((n.head=t).done=!1,u):d},n.inflateSetDictionary=function(e,t){var n,r=t.length;return e&&e.state?(n=e.state).wrap!==0&&n.mode!==11?d:n.mode===11&&i(1,t,r,0)!==n.check?-3:T(e,t,r,r)?(n.mode=31,-4):(n.havedict=1,u):d},n.inflateInfo=`pako inflate (from Nodeca project)`},{"../utils/common":41,"./adler32":43,"./crc32":45,"./inffast":48,"./inftrees":50}],50:[function(e,t,n){var r=e(`../utils/common`),i=[3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258,0,0],a=[16,16,16,16,16,16,16,16,17,17,17,17,18,18,18,18,19,19,19,19,20,20,20,20,21,21,21,21,16,72,78],o=[1,2,3,4,5,7,9,13,17,25,33,49,65,97,129,193,257,385,513,769,1025,1537,2049,3073,4097,6145,8193,12289,16385,24577,0,0],s=[16,16,16,16,17,17,18,18,19,19,20,20,21,21,22,22,23,23,24,24,25,25,26,26,27,27,28,28,29,29,64,64];t.exports=function(e,t,n,c,l,u,d,f){var p,m,h,g,_,v,y,b,x,S=f.bits,C=0,w=0,T=0,E=0,D=0,O=0,k=0,A=0,j=0,M=0,N=null,P=0,F=new r.Buf16(16),I=new r.Buf16(16),L=null,R=0;for(C=0;C<=15;C++)F[C]=0;for(w=0;w<c;w++)F[t[n+w]]++;for(D=S,E=15;1<=E&&F[E]===0;E--);if(E<D&&(D=E),E===0)return l[u++]=20971520,l[u++]=20971520,f.bits=1,0;for(T=1;T<E&&F[T]===0;T++);for(D<T&&(D=T),C=A=1;C<=15;C++)if(A<<=1,(A-=F[C])<0)return-1;if(0<A&&(e===0||E!==1))return-1;for(I[1]=0,C=1;C<15;C++)I[C+1]=I[C]+F[C];for(w=0;w<c;w++)t[n+w]!==0&&(d[I[t[n+w]]++]=w);if(v=e===0?(N=L=d,19):e===1?(N=i,P-=257,L=a,R-=257,256):(N=o,L=s,-1),C=T,_=u,k=w=M=0,h=-1,g=(j=1<<(O=D))-1,e===1&&852<j||e===2&&592<j)return 1;for(;;){for(y=C-k,x=d[w]<v?(b=0,d[w]):d[w]>v?(b=L[R+d[w]],N[P+d[w]]):(b=96,0),p=1<<C-k,T=m=1<<O;l[_+(M>>k)+(m-=p)]=y<<24|b<<16|x,m!==0;);for(p=1<<C-1;M&p;)p>>=1;if(p===0?M=0:(M&=p-1,M+=p),w++,--F[C]==0){if(C===E)break;C=t[n+d[w]]}if(D<C&&(M&g)!==h){for(k===0&&(k=D),_+=T,A=1<<(O=C-k);O+k<E&&!((A-=F[O+k])<=0);)O++,A<<=1;if(j+=1<<O,e===1&&852<j||e===2&&592<j)return 1;l[h=M&g]=D<<24|O<<16|_-u}}return M!==0&&(l[_+M]=C-k<<24|4194304),f.bits=D,0}},{"../utils/common":41}],51:[function(e,t,n){t.exports={2:`need dictionary`,1:`stream end`,0:``,"-1":`file error`,"-2":`stream error`,"-3":`data error`,"-4":`insufficient memory`,"-5":`buffer error`,"-6":`incompatible version`}},{}],52:[function(e,t,n){var r=e(`../utils/common`),i=0,a=1;function o(e){for(var t=e.length;0<=--t;)e[t]=0}var s=0,c=29,l=256,u=l+1+c,d=30,f=19,p=2*u+1,m=15,h=16,g=7,_=256,v=16,y=17,b=18,x=[0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0],S=[0,0,0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11,12,12,13,13],C=[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,2,3,7],w=[16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15],T=Array(2*(u+2));o(T);var E=Array(2*d);o(E);var D=Array(512);o(D);var O=Array(256);o(O);var k=Array(c);o(k);var A,j,M,N=Array(d);function P(e,t,n,r,i){this.static_tree=e,this.extra_bits=t,this.extra_base=n,this.elems=r,this.max_length=i,this.has_stree=e&&e.length}function F(e,t){this.dyn_tree=e,this.max_code=0,this.stat_desc=t}function I(e){return e<256?D[e]:D[256+(e>>>7)]}function L(e,t){e.pending_buf[e.pending++]=255&t,e.pending_buf[e.pending++]=t>>>8&255}function R(e,t,n){e.bi_valid>h-n?(e.bi_buf|=t<<e.bi_valid&65535,L(e,e.bi_buf),e.bi_buf=t>>h-e.bi_valid,e.bi_valid+=n-h):(e.bi_buf|=t<<e.bi_valid&65535,e.bi_valid+=n)}function z(e,t,n){R(e,n[2*t],n[2*t+1])}function B(e,t){for(var n=0;n|=1&e,e>>>=1,n<<=1,0<--t;);return n>>>1}function V(e,t,n){var r,i,a=Array(m+1),o=0;for(r=1;r<=m;r++)a[r]=o=o+n[r-1]<<1;for(i=0;i<=t;i++){var s=e[2*i+1];s!==0&&(e[2*i]=B(a[s]++,s))}}function H(e){for(var t=0;t<u;t++)e.dyn_ltree[2*t]=0;for(t=0;t<d;t++)e.dyn_dtree[2*t]=0;for(t=0;t<f;t++)e.bl_tree[2*t]=0;e.dyn_ltree[2*_]=1,e.opt_len=e.static_len=0,e.last_lit=e.matches=0}function U(e){8<e.bi_valid?L(e,e.bi_buf):0<e.bi_valid&&(e.pending_buf[e.pending++]=e.bi_buf),e.bi_buf=0,e.bi_valid=0}function W(e,t,n,r){var i=2*t,a=2*n;return e[i]<e[a]||e[i]===e[a]&&r[t]<=r[n]}function G(e,t,n){for(var r=e.heap[n],i=n<<1;i<=e.heap_len&&(i<e.heap_len&&W(t,e.heap[i+1],e.heap[i],e.depth)&&i++,!W(t,r,e.heap[i],e.depth));)e.heap[n]=e.heap[i],n=i,i<<=1;e.heap[n]=r}function K(e,t,n){var r,i,a,o,s=0;if(e.last_lit!==0)for(;r=e.pending_buf[e.d_buf+2*s]<<8|e.pending_buf[e.d_buf+2*s+1],i=e.pending_buf[e.l_buf+s],s++,r===0?z(e,i,t):(z(e,(a=O[i])+l+1,t),(o=x[a])!==0&&R(e,i-=k[a],o),z(e,a=I(--r),n),(o=S[a])!==0&&R(e,r-=N[a],o)),s<e.last_lit;);z(e,_,t)}function q(e,t){var n,r,i,a=t.dyn_tree,o=t.stat_desc.static_tree,s=t.stat_desc.has_stree,c=t.stat_desc.elems,l=-1;for(e.heap_len=0,e.heap_max=p,n=0;n<c;n++)a[2*n]===0?a[2*n+1]=0:(e.heap[++e.heap_len]=l=n,e.depth[n]=0);for(;e.heap_len<2;)a[2*(i=e.heap[++e.heap_len]=l<2?++l:0)]=1,e.depth[i]=0,e.opt_len--,s&&(e.static_len-=o[2*i+1]);for(t.max_code=l,n=e.heap_len>>1;1<=n;n--)G(e,a,n);for(i=c;n=e.heap[1],e.heap[1]=e.heap[e.heap_len--],G(e,a,1),r=e.heap[1],e.heap[--e.heap_max]=n,e.heap[--e.heap_max]=r,a[2*i]=a[2*n]+a[2*r],e.depth[i]=(e.depth[n]>=e.depth[r]?e.depth[n]:e.depth[r])+1,a[2*n+1]=a[2*r+1]=i,e.heap[1]=i++,G(e,a,1),2<=e.heap_len;);e.heap[--e.heap_max]=e.heap[1],function(e,t){var n,r,i,a,o,s,c=t.dyn_tree,l=t.max_code,u=t.stat_desc.static_tree,d=t.stat_desc.has_stree,f=t.stat_desc.extra_bits,h=t.stat_desc.extra_base,g=t.stat_desc.max_length,_=0;for(a=0;a<=m;a++)e.bl_count[a]=0;for(c[2*e.heap[e.heap_max]+1]=0,n=e.heap_max+1;n<p;n++)g<(a=c[2*c[2*(r=e.heap[n])+1]+1]+1)&&(a=g,_++),c[2*r+1]=a,l<r||(e.bl_count[a]++,o=0,h<=r&&(o=f[r-h]),s=c[2*r],e.opt_len+=s*(a+o),d&&(e.static_len+=s*(u[2*r+1]+o)));if(_!==0){do{for(a=g-1;e.bl_count[a]===0;)a--;e.bl_count[a]--,e.bl_count[a+1]+=2,e.bl_count[g]--,_-=2}while(0<_);for(a=g;a!==0;a--)for(r=e.bl_count[a];r!==0;)l<(i=e.heap[--n])||(c[2*i+1]!==a&&(e.opt_len+=(a-c[2*i+1])*c[2*i],c[2*i+1]=a),r--)}}(e,t),V(a,l,e.bl_count)}function J(e,t,n){var r,i,a=-1,o=t[1],s=0,c=7,l=4;for(o===0&&(c=138,l=3),t[2*(n+1)+1]=65535,r=0;r<=n;r++)i=o,o=t[2*(r+1)+1],++s<c&&i===o||(s<l?e.bl_tree[2*i]+=s:i===0?s<=10?e.bl_tree[2*y]++:e.bl_tree[2*b]++:(i!==a&&e.bl_tree[2*i]++,e.bl_tree[2*v]++),a=i,l=(s=0)===o?(c=138,3):i===o?(c=6,3):(c=7,4))}function Y(e,t,n){var r,i,a=-1,o=t[1],s=0,c=7,l=4;for(o===0&&(c=138,l=3),r=0;r<=n;r++)if(i=o,o=t[2*(r+1)+1],!(++s<c&&i===o)){if(s<l)for(;z(e,i,e.bl_tree),--s!=0;);else i===0?s<=10?(z(e,y,e.bl_tree),R(e,s-3,3)):(z(e,b,e.bl_tree),R(e,s-11,7)):(i!==a&&(z(e,i,e.bl_tree),s--),z(e,v,e.bl_tree),R(e,s-3,2));a=i,l=(s=0)===o?(c=138,3):i===o?(c=6,3):(c=7,4)}}o(N);var X=!1;function Z(e,t,n,i){R(e,(s<<1)+ +!!i,3),function(e,t,n,i){U(e),L(e,n),L(e,~n),r.arraySet(e.pending_buf,e.window,t,n,e.pending),e.pending+=n}(e,t,n,!0)}n._tr_init=function(e){X||=(function(){var e,t,n,r,i,a=Array(m+1);for(r=n=0;r<c-1;r++)for(k[r]=n,e=0;e<1<<x[r];e++)O[n++]=r;for(O[n-1]=r,r=i=0;r<16;r++)for(N[r]=i,e=0;e<1<<S[r];e++)D[i++]=r;for(i>>=7;r<d;r++)for(N[r]=i<<7,e=0;e<1<<S[r]-7;e++)D[256+i++]=r;for(t=0;t<=m;t++)a[t]=0;for(e=0;e<=143;)T[2*e+1]=8,e++,a[8]++;for(;e<=255;)T[2*e+1]=9,e++,a[9]++;for(;e<=279;)T[2*e+1]=7,e++,a[7]++;for(;e<=287;)T[2*e+1]=8,e++,a[8]++;for(V(T,u+1,a),e=0;e<d;e++)E[2*e+1]=5,E[2*e]=B(e,5);A=new P(T,x,l+1,u,m),j=new P(E,S,0,d,m),M=new P([],C,0,f,g)}(),!0),e.l_desc=new F(e.dyn_ltree,A),e.d_desc=new F(e.dyn_dtree,j),e.bl_desc=new F(e.bl_tree,M),e.bi_buf=0,e.bi_valid=0,H(e)},n._tr_stored_block=Z,n._tr_flush_block=function(e,t,n,r){var o,s,c=0;0<e.level?(e.strm.data_type===2&&(e.strm.data_type=function(e){var t,n=0xf3ffc07f;for(t=0;t<=31;t++,n>>>=1)if(1&n&&e.dyn_ltree[2*t]!==0)return i;if(e.dyn_ltree[18]!==0||e.dyn_ltree[20]!==0||e.dyn_ltree[26]!==0)return a;for(t=32;t<l;t++)if(e.dyn_ltree[2*t]!==0)return a;return i}(e)),q(e,e.l_desc),q(e,e.d_desc),c=function(e){var t;for(J(e,e.dyn_ltree,e.l_desc.max_code),J(e,e.dyn_dtree,e.d_desc.max_code),q(e,e.bl_desc),t=f-1;3<=t&&e.bl_tree[2*w[t]+1]===0;t--);return e.opt_len+=3*(t+1)+5+5+4,t}(e),o=e.opt_len+3+7>>>3,(s=e.static_len+3+7>>>3)<=o&&(o=s)):o=s=n+5,n+4<=o&&t!==-1?Z(e,t,n,r):e.strategy===4||s===o?(R(e,2+ +!!r,3),K(e,T,E)):(R(e,4+ +!!r,3),function(e,t,n,r){var i;for(R(e,t-257,5),R(e,n-1,5),R(e,r-4,4),i=0;i<r;i++)R(e,e.bl_tree[2*w[i]+1],3);Y(e,e.dyn_ltree,t-1),Y(e,e.dyn_dtree,n-1)}(e,e.l_desc.max_code+1,e.d_desc.max_code+1,c+1),K(e,e.dyn_ltree,e.dyn_dtree)),H(e),r&&U(e)},n._tr_tally=function(e,t,n){return e.pending_buf[e.d_buf+2*e.last_lit]=t>>>8&255,e.pending_buf[e.d_buf+2*e.last_lit+1]=255&t,e.pending_buf[e.l_buf+e.last_lit]=255&n,e.last_lit++,t===0?e.dyn_ltree[2*n]++:(e.matches++,t--,e.dyn_ltree[2*(O[n]+l+1)]++,e.dyn_dtree[2*I(t)]++),e.last_lit===e.lit_bufsize-1},n._tr_align=function(e){R(e,2,3),z(e,_,T),function(e){e.bi_valid===16?(L(e,e.bi_buf),e.bi_buf=0,e.bi_valid=0):8<=e.bi_valid&&(e.pending_buf[e.pending++]=255&e.bi_buf,e.bi_buf>>=8,e.bi_valid-=8)}(e)}},{"../utils/common":41}],53:[function(e,t,n){t.exports=function(){this.input=null,this.next_in=0,this.avail_in=0,this.total_in=0,this.output=null,this.next_out=0,this.avail_out=0,this.total_out=0,this.msg=``,this.state=null,this.data_type=2,this.adler=0}},{}],54:[function(e,t,n){(function(e){(function(e,t){if(!e.setImmediate){var n,r,i,a,o=1,s={},c=!1,l=e.document,u=Object.getPrototypeOf&&Object.getPrototypeOf(e);u=u&&u.setTimeout?u:e,n={}.toString.call(e.process)===`[object process]`?function(e){process.nextTick(function(){f(e)})}:function(){if(e.postMessage&&!e.importScripts){var t=!0,n=e.onmessage;return e.onmessage=function(){t=!1},e.postMessage(``,`*`),e.onmessage=n,t}}()?(a=`setImmediate$`+Math.random()+`$`,e.addEventListener?e.addEventListener(`message`,p,!1):e.attachEvent(`onmessage`,p),function(t){e.postMessage(a+t,`*`)}):e.MessageChannel?((i=new MessageChannel).port1.onmessage=function(e){f(e.data)},function(e){i.port2.postMessage(e)}):l&&`onreadystatechange`in l.createElement(`script`)?(r=l.documentElement,function(e){var t=l.createElement(`script`);t.onreadystatechange=function(){f(e),t.onreadystatechange=null,r.removeChild(t),t=null},r.appendChild(t)}):function(e){setTimeout(f,0,e)},u.setImmediate=function(e){typeof e!=`function`&&(e=Function(``+e));for(var t=Array(arguments.length-1),r=0;r<t.length;r++)t[r]=arguments[r+1];return s[o]={callback:e,args:t},n(o),o++},u.clearImmediate=d}function d(e){delete s[e]}function f(e){if(c)setTimeout(f,0,e);else{var n=s[e];if(n){c=!0;try{(function(e){var n=e.callback,r=e.args;switch(r.length){case 0:n();break;case 1:n(r[0]);break;case 2:n(r[0],r[1]);break;case 3:n(r[0],r[1],r[2]);break;default:n.apply(t,r)}})(n)}finally{d(e),c=!1}}}}function p(t){t.source===e&&typeof t.data==`string`&&t.data.indexOf(a)===0&&f(+t.data.slice(a.length))}})(typeof self>`u`?e===void 0?this:e:self)}).call(this,typeof global<`u`?global:typeof self<`u`?self:typeof window<`u`?window:{})},{}]},{},[10])(10)})}))(),1);function s(e,t){let n=URL.createObjectURL(e),r=document.createElement(`a`);r.href=n,r.download=t,document.body.appendChild(r),r.click(),r.remove(),setTimeout(()=>URL.revokeObjectURL(n),1500)}async function c(e,t=!1){try{let n=await fetch(e,{cache:`no-store`});if(!n.ok||(n.headers.get(`content-type`)||``).toLowerCase().includes(`text/html`))return null;let r=await n.blob();if(r.size<32)return null;if(t){let e=new Uint8Array(await r.slice(0,4).arrayBuffer());if(e[0]!==137||e[1]!==80||e[2]!==78||e[3]!==71)return null}return r}catch{return null}}async function l(e){try{let t=document.createElement(`canvas`);t.width=e,t.height=e;let n=t.getContext(`2d`);if(!n)return null;let r=n.createLinearGradient(0,0,e,e);return r.addColorStop(0,`#059669`),r.addColorStop(1,`#0891b2`),n.fillStyle=r,n.fillRect(0,0,e,e),n.fillStyle=`#ffffff`,n.font=`bold ${Math.round(e*.48)}px sans-serif`,n.textAlign=`center`,n.textBaseline=`middle`,n.fillText(`SM`,e/2,e/2+e*.03),await new Promise(e=>t.toBlob(t=>e(t),`image/png`))}catch{return null}}function u(e){let t=(e||(typeof window<`u`?window.location.origin:`https://example.com`)).replace(/\/+$/,``);return{relayOrigin:t.includes(`ais-dev-`)?t.replace(`ais-dev-`,`ais-pre-`):t,rawOrigin:t}}async function d(n,i){let{relayOrigin:a,rawOrigin:d}=u();try{let e=null;try{let t=typeof localStorage<`u`?localStorage.getItem(`ivac_pro_prefs_v1`):null;t&&(e=JSON.parse(t))}catch{e=null}let t=await fetch(`/api/extension/build-zip`,{method:`POST`,headers:{"Content-Type":`application/json`},body:JSON.stringify({profiles:n,prefs:e,relayOrigin:a,rawOrigin:d})}),r=(t.headers.get(`content-type`)||``).toLowerCase();if(t.ok&&(r.includes(`application/zip`)||r.includes(`application/octet-stream`))){let e=await t.blob();if(e.size>1e4){s(e,`Slot-Master-Pro-3.26.0-Chrome-Extension.zip`);return}}}catch{}let h=new o.default,g=[`https://*.ivacbd.com/*`,`https://ivacbd.com/*`,`https://*.indianvisa-bangladesh.nic.in/*`,`https://*.bka.sh/*`,`https://*.bkash.com/*`,`https://*.mynagad.com/*`,`https://*.nagad.com.bd/*`,`https://*.sslcommerz.com/*`,`https://*.upaybd.com/*`,`https://*.dutchbanglabank.com/*`],_={manifest_version:3,name:`Slot Master Pro 3.26.0`,version:`3.26.0`,author:`মোঃ মনিরুজ্জামান রাসেল (017rasel@gmail.com | WhatsApp: 01740610375)`,description:`Complete multi-profile Indian Visa appointment assistant with 5-tab menu (Run, Profiles, Vault & Cookies, Android OTP, Settings), auto-fill, floating IVAC HUD, and EN/BN dark-light UI.`,permissions:[`storage`,`alarms`,`notifications`,`cookies`,`tabs`,`activeTab`,`scripting`],host_permissions:Array.from(new Set([...g,`https://*.run.app/*`,`https://api.telegram.org/*`,`${a}/*`,`${d}/*`])),icons:{16:`icons/icon-16.png`,48:`icons/icon-48.png`,128:`icons/icon-128.png`},action:{default_popup:`popup.html`,default_title:`Slot Master Pro 3.26.0`,default_icon:{16:`icons/icon-16.png`,48:`icons/icon-48.png`,128:`icons/icon-128.png`}},background:{service_worker:`background.js`},content_scripts:[{matches:g,js:[`content.js`],run_at:`document_idle`,all_frames:!0}],web_accessible_resources:[{resources:[`presets/profiles.json`,`presets/bridge.json`,`presets/catalog.json`,`icons/*.png`],matches:[`<all_urls>`]}],options_page:`options.html`};h.file(`manifest.json`,JSON.stringify(_,null,2));let v=await c(`/icon-16.png`,!0)||await l(16),y=await c(`/icon-48.png`,!0)||await l(48),b=await c(`/icon-128.png`,!0)||await l(128);v&&h.file(`icons/icon-16.png`,v),y&&h.file(`icons/icon-48.png`,y),b&&h.file(`icons/icon-128.png`,b);let x=await c(i,!1);x&&h.file(`promo/promotional-banner-1280x720.jpg`,x);let S=n.map(e=>{let n=t.find(t=>t.id===e.missionId),r=n?.centers.find(t=>t.id===e.centerId),i=Array.isArray(e.webfiles)?[0,1,2,3].map(t=>{let n=e.webfiles.find(e=>e.slotIndex===t);return{slotIndex:t,fileId:null,fileName:n?.fileName||null,fileSize:n?.fileSize||0,fileHash:n?.fileHash||null,extractedName:n?.extractedApplicant?.fullName||``,extractedBgdr:n?.extractedApplicant?.bgdrNo||``}}):[0,1,2,3].map(e=>({slotIndex:e,fileId:null,fileName:null,fileSize:0,fileHash:null,extractedName:``,extractedBgdr:``}));return{id:e.id,label:e.label,applicantName:e.extractedApplicant?.fullName||e.applicantName||``,dateOfBirth:e.dateOfBirth||e.extractedApplicant?.dateOfBirth||``,email:e.extractedApplicant?.email||e.email||``,phone:e.extractedApplicant?.mobileNo||e.phone||``,bgdrNo:e.extractedApplicant?.bgdrNo||``,passportNo:e.extractedApplicant?.passportNo||``,missionId:e.missionId,missionName:n?.nameEn||e.missionId,centerId:e.centerId,centerName:r?.nameEn||e.centerId,visaCategory:e.visaCategory,preferredDates:Array.isArray(e.preferredDates)?e.preferredDates:[],retryIntervalSec:Math.max(1,Math.min(60,Number(e.retryIntervalSec)||2)),maxPdfRetries:e.maxPdfRetries||3,paymentProvider:e.paymentProvider||`bkash`,androidPairingCode:e.androidPairingCode||``,webfiles:i}});h.file(`presets/profiles.json`,JSON.stringify(S,null,2)),h.file(`presets/catalog.json`,JSON.stringify({missions:t,visaCategories:e,paymentProviders:r},null,2)),h.file(`presets/bridge.json`,JSON.stringify({relayBaseUrl:a,defaultPairingCode:n[0]?.androidPairingCode||``,pollIntervalMs:2e3,profilePairingCodes:Object.fromEntries(n.map(e=>[e.id,e.androidPairingCode||``]))},null,2)),h.file(`pdfParser.js`,`// Slot Master Pro 3.26.0 — Offline PDF Text & Indian Visa Field Parser
(function (global) {
  const MONTH_MAP = {
    jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4,
    may: 5, jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8,
    sep: 9, sept: 9, september: 9, oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12,
  };

  function isValidDate(y, m, d) {
    if (y < 1900 || y > 2035 || m < 1 || m > 12 || d < 1 || d > 31) return false;
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
  }

  function fmtIso(y, m, d) {
    if (!isValidDate(y, m, d)) return '';
    return String(y).padStart(4, '0') + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0');
  }

  function normalizeDateToIso(raw) {
    if (!raw) return '';
    const clean = String(raw)
      .replace(/^(?:dob|date\\s*of\\s*birth|birth\\s*date|born)\\s*[:\\-]?\\s*/i, '')
      .replace(/,/g, ' ')
      .replace(/\\s+/g, ' ')
      .trim();
    if (!clean) return '';
    let m = /^(\\d{4})[/.\\-\\s](\\d{1,2})[/.\\-\\s](\\d{1,2})\\b/.exec(clean);
    if (m) return fmtIso(Number(m[1]), Number(m[2]), Number(m[3]));
    m = /^(\\d{1,2})[/.\\-\\s](\\d{1,2})[/.\\-\\s](\\d{4})\\b/.exec(clean);
    if (m) {
      const a = Number(m[1]), b = Number(m[2]), y = Number(m[3]);
      if (b > 12 && a <= 12) return fmtIso(y, a, b);
      return fmtIso(y, b, a);
    }
    m = /^(\\d{1,2})[/.\\-\\s]+([a-zA-Z]{3,9})[/.\\-\\s]+(\\d{4})\\b/.exec(clean);
    if (m && MONTH_MAP[m[2].toLowerCase()]) {
      return fmtIso(Number(m[3]), MONTH_MAP[m[2].toLowerCase()], Number(m[1]));
    }
    m = /^([a-zA-Z]{3,9})[/.\\-\\s]+(\\d{1,2})[/.\\-\\s]+(\\d{4})\\b/.exec(clean);
    if (m && MONTH_MAP[m[1].toLowerCase()]) {
      return fmtIso(Number(m[3]), MONTH_MAP[m[1].toLowerCase()], Number(m[2]));
    }
    return '';
  }

  async function computeSha256(blob) {
    const buf = await blob.arrayBuffer();
    const digest = await crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  async function inflateBytes(u8) {
    if (typeof DecompressionStream === 'undefined') return null;
    for (const fmt of ['deflate', 'deflate-raw']) {
      try {
        const ds = new DecompressionStream(fmt);
        const writer = ds.writable.getWriter();
        writer.write(u8);
        writer.close();
        const reader = ds.readable.getReader();
        const chunks = [];
        let total = 0;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            chunks.push(value);
            total += value.length;
            if (total > 4 * 1024 * 1024) break;
          }
        }
        const out = new Uint8Array(total);
        let offset = 0;
        for (const c of chunks) {
          out.set(c, offset);
          offset += c.length;
        }
        if (out.length > 0) return out;
      } catch (_e) {}
    }
    return null;
  }

  function bytesToLatin1(u8) {
    let out = '';
    const step = 16384;
    for (let i = 0; i < u8.length; i += step) {
      out += String.fromCharCode.apply(null, u8.subarray(i, i + step));
    }
    return out;
  }

  function decodePdfLiteral(str) {
    let out = '';
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      if (ch === '\\\\' && i + 1 < str.length) {
        const n = str[++i];
        if (n === 'n') out += '\\n';
        else if (n === 'r') out += '\\r';
        else if (n === 't') out += '\\t';
        else if (n === 'b' || n === 'f') out += ' ';
        else if (n === '(' || n === ')' || n === '\\\\') out += n;
        else if (n >= '0' && n <= '7') {
          let oct = n;
          if (i + 1 < str.length && str[i + 1] >= '0' && str[i + 1] <= '7') oct += str[++i];
          if (i + 1 < str.length && str[i + 1] >= '0' && str[i + 1] <= '7') oct += str[++i];
          const code = parseInt(oct, 8);
          if (code >= 32 && code < 127) out += String.fromCharCode(code);
        } else if (n === '\\r' || n === '\\n') {
          // line continuation
        } else {
          out += n;
        }
      } else {
        out += ch;
      }
    }
    return out;
  }

  function decodePdfHex(hex) {
    const clean = hex.replace(/[^0-9A-Fa-f]/g, '');
    if (clean.length < 2) return '';
    if (clean.toUpperCase().startsWith('FEFF') && clean.length >= 8) {
      let out = '';
      for (let i = 4; i + 3 < clean.length; i += 4) {
        const code = parseInt(clean.slice(i, i + 4), 16);
        if (code >= 32 && code < 65535) out += String.fromCharCode(code);
      }
      return out;
    }
    // Heuristic: UTF-16BE without BOM (00XX00YY...)
    if (clean.length >= 8 && clean.length % 4 === 0 && clean.slice(0, 2) === '00' && clean.slice(4, 6) === '00') {
      let out = '';
      for (let i = 0; i + 3 < clean.length; i += 4) {
        const code = parseInt(clean.slice(i, i + 4), 16);
        if (code >= 32 && code < 65535) out += String.fromCharCode(code);
      }
      return out;
    }
    let out = '';
    for (let i = 0; i + 1 < clean.length; i += 2) {
      const code = parseInt(clean.slice(i, i + 2), 16);
      if (code >= 32 && code < 127) out += String.fromCharCode(code);
    }
    return out;
  }

  function extractTextFromContentStream(streamText) {
    const parts = [];
    let i = 0;
    const len = streamText.length;
    while (i < len) {
      const ch = streamText[i];
      if (ch === '(') {
        let depth = 1;
        let j = i + 1;
        let raw = '';
        while (j < len && depth > 0) {
          const c = streamText[j];
          if (c === '\\\\' && j + 1 < len) {
            raw += c + streamText[j + 1];
            j += 2;
            continue;
          }
          if (c === '(') depth++;
          else if (c === ')') {
            depth--;
            if (depth === 0) break;
          }
          raw += c;
          j++;
        }
        const decoded = decodePdfLiteral(raw);
        if (decoded && /[A-Za-z0-9@.:/\\-]/.test(decoded)) parts.push(decoded);
        i = j + 1;
      } else if (ch === '<' && streamText[i + 1] !== '<') {
        const end = streamText.indexOf('>', i + 1);
        if (end > i + 1 && end - i < 2048) {
          const hex = streamText.slice(i + 1, end);
          if (/^[0-9A-Fa-f\\s]+$/.test(hex)) {
            const decoded = decodePdfHex(hex);
            if (decoded && /[A-Za-z0-9@.:/\\-]/.test(decoded)) parts.push(decoded);
          }
          i = end + 1;
        } else {
          i++;
        }
      } else if (
        (ch === 'T' && (streamText[i + 1] === '*' || streamText[i + 1] === 'd' || streamText[i + 1] === 'D' || streamText[i + 1] === 'm')) ||
        (ch === 'E' && streamText[i + 1] === 'T')
      ) {
        parts.push('\\n');
        i += 2;
      } else {
        i++;
      }
    }
    return parts.join(' ').replace(/ *\\n */g, '\\n').replace(/\\n{2,}/g, '\\n');
  }

  function indexOfBytes(haystack, needle, start) {
    outer: for (let i = start; i <= haystack.length - needle.length; i++) {
      for (let j = 0; j < needle.length; j++) {
        if (haystack[i + j] !== needle[j]) continue outer;
      }
      return i;
    }
    return -1;
  }

  async function extractRawTextFromPdf(blob) {
    const ab = await blob.arrayBuffer();
    const u8 = new Uint8Array(ab);
    const enc = new TextEncoder();
    const streamTok = enc.encode('stream');
    const endStreamTok = enc.encode('endstream');

    const extractedChunks = [];
    let pos = 0;
    let streamCount = 0;

    while (pos < u8.length && streamCount < 160) {
      const sIdx = indexOfBytes(u8, streamTok, pos);
      if (sIdx < 0) break;

      // Ensure not 'endstream'
      if (sIdx >= 3 && u8[sIdx - 3] === 101 && u8[sIdx - 2] === 110 && u8[sIdx - 1] === 100) {
        pos = sIdx + 6;
        continue;
      }

      let dataStart = sIdx + 6;
      if (u8[dataStart] === 13 && u8[dataStart + 1] === 10) dataStart += 2;
      else if (u8[dataStart] === 10 || u8[dataStart] === 13) dataStart += 1;
      else {
        pos = sIdx + 6;
        continue;
      }

      const eIdx = indexOfBytes(u8, endStreamTok, dataStart);
      if (eIdx < 0) break;

      let dataEnd = eIdx;
      while (dataEnd > dataStart && (u8[dataEnd - 1] === 10 || u8[dataEnd - 1] === 13)) {
        dataEnd--;
      }

      const headerStart = Math.max(0, sIdx - 320);
      const headerStr = bytesToLatin1(u8.subarray(headerStart, sIdx));
      const isImage = /\\/Subtype\\s*\\/Image\\b/i.test(headerStr);
      const isFlate = /\\/FlateDecode\\b/i.test(headerStr);
      const sliceLen = dataEnd - dataStart;

      if (!isImage && sliceLen > 0 && sliceLen < 2 * 1024 * 1024) {
        streamCount++;
        const rawSlice = u8.subarray(dataStart, dataEnd);
        let decodedBytes = rawSlice;
        if (isFlate) {
          const inflated = await inflateBytes(rawSlice);
          if (inflated) decodedBytes = inflated;
          else decodedBytes = null;
        }
        if (decodedBytes && decodedBytes.length > 0) {
          const textCandidate = bytesToLatin1(decodedBytes);
          if (textCandidate.includes('BT') || textCandidate.includes('Tj') || textCandidate.includes('TJ')) {
            const parsed = extractTextFromContentStream(textCandidate);
            if (parsed.trim().length > 2) extractedChunks.push(parsed);
          } else if (/[A-Za-z]{4,}/.test(textCandidate) && !textCandidate.includes('\\u0000\\u0000\\u0000')) {
            const readable = textCandidate.replace(/[^\\x20-\\x7E\\n]/g, ' ').replace(/ {2,}/g, ' ');
            if (readable.trim().length > 10) extractedChunks.push(readable);
          }
        }
      }

      pos = eIdx + 9;
    }

    // Fallback scan on full file for uncompressed ASCII strings (e.g. BGDR / email / phone)
    if (extractedChunks.join('\\n').length < 40) {
      const latin = bytesToLatin1(u8.subarray(0, Math.min(u8.length, 512 * 1024)));
      const fallback = extractTextFromContentStream(latin);
      if (fallback.trim().length > 10) extractedChunks.push(fallback);
    }

    return extractedChunks.join('\\n');
  }

  function matchCatalogFields(info, catalog) {
    const result = { missionId: '', centerId: '', visaCategory: '' };
    const missions = catalog?.missions || [];
    const visas = catalog?.visaCategories || [];
    const combinedLocation = ((info.missionName || '') + ' ' + (info.centerName || '') + ' ' + (info.rawSnippet || '')).toLowerCase();

    for (const m of missions) {
      for (const c of m.centers || []) {
        const cName = (c.nameEn || '').toLowerCase().replace(/ivac\\s*/i, '').trim();
        if (cName.length >= 4 && combinedLocation.includes(cName)) {
          result.missionId = m.id;
          result.centerId = c.id;
          break;
        }
      }
      if (result.centerId) break;
    }

    if (!result.missionId) {
      for (const m of missions) {
        const mKey = (m.id || '').toLowerCase();
        const mName = (m.nameEn || '').toLowerCase();
        if ((mKey.length >= 4 && combinedLocation.includes(mKey)) || (mName.length >= 4 && combinedLocation.includes(mName))) {
          result.missionId = m.id;
          result.centerId = m.centers?.[0]?.id || '';
          break;
        }
      }
    }

    const vStr = (info.visaCategory || '').toLowerCase();
    if (vStr) {
      if (vStr.includes('medical') && vStr.includes('attendant')) {
        const found = visas.find((v) => v.id.includes('attendant'));
        if (found) result.visaCategory = found.id;
      }
      if (!result.visaCategory) {
        for (const v of visas) {
          const vn = (v.nameEn || '').toLowerCase();
          if (vStr.includes(v.id.toLowerCase()) || vStr.includes(vn.split(' ')[0])) {
            result.visaCategory = v.id;
            break;
          }
        }
      }
    }

    return result;
  }

  async function extractApplicantFromPdfBlob(blob, fileName, catalog) {
    const rawText = await extractRawTextFromPdf(blob);
    const normalized = rawText.replace(/\\r/g, '\\n').replace(/[ \\t]+/g, ' ').trim();

    const bgdrMatch = normalized.match(/\\b(BGD[A-Z0-9]{6,14})\\b/i) || String(fileName || '').match(/\\b(BGD[A-Z0-9]{6,14})\\b/i);
    const emailMatch = normalized.match(/\\b([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,})\\b/);
    const mobileMatch = normalized.match(/(?:\\+?880|0)(1[3-9]\\d{8})\\b/);
    const passportMatch =
      normalized.match(/(?:Passport\\s*(?:No|Number|#)?\\s*[:\\-]?\\s*)([A-Z]{1,2}\\d{6,8})\\b/i) ||
      normalized.match(/\\b([AE]\\d{8})\\b/);

    let dob = '';
    const dobLabeled = normalized.match(
      /(?:Date\\s*of\\s*Birth|D\\.?\\s*O\\.?\\s*B\\.?)\\s*[:\\-]?\\s*(\\d{1,2}[/.\\-\\s](?:\\d{1,2}|[A-Za-z]{3,9})[/.\\-\\s]\\d{4}|\\d{4}[/.\\-\\s]\\d{1,2}[/.\\-\\s]\\d{1,2}|[A-Za-z]{3,9}\\s+\\d{1,2},?\\s+\\d{4})/i
    );
    if (dobLabeled && dobLabeled[1]) {
      dob = normalizeDateToIso(dobLabeled[1]) || '';
    }

    let visaCategory = '';
    const visaLabeled = normalized.match(
      /(?:Visa\\s*Type|Type\\s*of\\s*Visa|Visa\\s*Category|Category\\s*of\\s*Visa)\\s*[:\\-]?\\s*([A-Za-z][A-Za-z\\s/\\-()]{2,40})/i
    );
    if (visaLabeled && visaLabeled[1]) {
      visaCategory = visaLabeled[1]
        .split(/\\n|No\\.?\\s*of\\s*Entries|Duration|Purpose|Entries|Period|Valid|Mission|Place|Sex|Gender/i)[0]
        .trim();
    }

    let missionName = '';
    const missionLabeled = normalized.match(
      /(?:Indian\\s*Mission|Mission(?:\\s*Office)?)\\s*[:\\-]?\\s*([A-Za-z][A-Za-z\\s()/\\-]{2,36})/i
    );
    if (missionLabeled && missionLabeled[1]) {
      missionName = missionLabeled[1]
        .split(/\\n|IVAC|Application|Center|Centre|Visa|Date|BGDR|Web\\s*File|Webfile|Ref/i)[0]
        .trim();
    }

    let centerName = '';
    const centerLabeled = normalized.match(
      /(?:IVAC\\s*(?:Center|Centre)?|Application\\s*(?:Center|Centre))\\s*[:\\-]?\\s*([A-Za-z][A-Za-z\\s()/\\-]{2,45})/i
    );
    if (centerLabeled && centerLabeled[1]) {
      centerName = centerLabeled[1]
        .split(/\\n|Visa|Date|Passport|Mobile|Email|BGDR|Web\\s*File|Webfile/i)[0]
        .trim();
    }

    let fullName = '';
    const fullNameLabeled = normalized.match(
      /(?:Applicant(?:'s)?\\s*Name|Full\\s*Name)\\s*[:\\-]?\\s*([A-Za-z][A-Za-z .'-]{2,50})/i
    );
    if (fullNameLabeled && fullNameLabeled[1]) {
      fullName = fullNameLabeled[1]
        .split(/\\n|Web\\s*File|Webfile|Application|BGDR|Nationality|Indian\\s*Mission|IVAC|Surname|Given|Date|DOB|Passport|Gender|Sex|Father|Mother|Mobile|Email/i)[0]
        .trim();
    } else {
      const given = normalized.match(/Given\\s*Name(?:\\(s\\))?\\s*[:\\-]?\\s*([A-Za-z][A-Za-z .'-]{1,40})/i);
      const surname = normalized.match(/Surname\\s*[:\\-]?\\s*([A-Za-z][A-Za-z .'-]{1,30})/i);
      if (given && given[1]) {
        const g = given[1].split(/\\n|Web\\s*File|Webfile|Application|BGDR|Surname|Date|DOB|Gender|Sex|Father|Mother/i)[0].trim();
        const s = surname && surname[1]
          ? surname[1].split(/\\n|Web\\s*File|Webfile|Application|BGDR|Given|Date|DOB|Gender|Sex|Father|Mother/i)[0].trim()
          : '';
        fullName = (g + ' ' + s).trim();
      }
    }

    const baseInfo = {
      fullName,
      bgdrNo: bgdrMatch ? bgdrMatch[1].toUpperCase() : '',
      mobileNo: mobileMatch ? '0' + mobileMatch[1] : '',
      email: emailMatch ? emailMatch[1].toLowerCase() : '',
      passportNo: passportMatch ? passportMatch[1].toUpperCase() : '',
      dateOfBirth: dob,
      missionName,
      centerName,
      visaCategory,
      rawSnippet: normalized.slice(0, 600),
    };

    const matched = matchCatalogFields(baseInfo, catalog);
    const extractedCount = [
      baseInfo.fullName,
      baseInfo.bgdrNo,
      baseInfo.mobileNo,
      baseInfo.email,
      baseInfo.passportNo,
      baseInfo.dateOfBirth,
      matched.missionId,
      matched.visaCategory,
    ].filter(Boolean).length;

    return {
      ...baseInfo,
      matchedMissionId: matched.missionId,
      matchedCenterId: matched.centerId,
      matchedVisaCategory: matched.visaCategory,
      extractedCount,
    };
  }

  global.SlotPdfParser = {
    computeSha256,
    normalizeDateToIso,
    extractApplicantFromPdfBlob,
  };
})(window);
`),h.file(`popup.html`,`<!doctype html>
<html lang="en" class="dark">
<head>
  <meta charset="UTF-8" />
  <title>Slot Master Pro 3.26.0</title>
  <link rel="stylesheet" href="popup.css" />
</head>
<body>
  <div class="shell" id="app">
    <header class="topbar">
      <div class="brand">
        <img src="icons/icon-48.png" alt="Logo" class="logo" />
        <div class="brand-text">
          <h1>Slot Master Pro</h1>
          <span class="ver">v3.26.0</span>
        </div>
      </div>
      <div class="top-actions">
        <button id="popoutBtn" type="button" class="chip" title="Open Full Window (Stays open during PDF upload)">↗</button>
        <button id="powerBtn" type="button" class="chip chip-power on" title="Master ON/OFF">ON</button>
        <button id="langBtn" type="button" class="chip">EN/বাং</button>
        <button id="themeBtn" type="button" class="chip">Light</button>
      </div>
    </header>

    <nav class="nav-rail" role="tablist" aria-label="Main Menu">
      <button type="button" class="nav-tab active" data-tab="run" id="tabRun">▶ Run</button>
      <button type="button" class="nav-tab" data-tab="profiles" id="tabProfiles">👥 Profiles</button>
      <button type="button" class="nav-tab" data-tab="vault" id="tabVault">🛡 Vault</button>
      <button type="button" class="nav-tab" data-tab="android" id="tabAndroid">📱 OTP</button>
      <button type="button" class="nav-tab" data-tab="settings" id="tabSettings">⚙ Settings</button>
    </nav>

    <div id="powerBanner" class="power-banner hidden">
      <span id="powerBannerText">Extension is OFF. Turn ON to run automation & OTP sync.</span>
      <button id="powerResumeBtn" type="button" class="chip chip-emerald">Turn ON</button>
    </div>

    <div id="windowGuideBanner" class="guide-banner hidden">
      <span id="windowGuideText">Full Window Mode active — click the highlighted button to choose your file without closing.</span>
      <button id="dismissGuideBtn" type="button" class="chip">✕</button>
    </div>

    <main class="content" id="mainScroll">
      <!-- TAB 1: RUN -->
      <section class="panel active" id="panel-run">
        <div class="card">
          <div class="row">
            <label class="lbl" id="lblActiveProfile" for="profileSelect">Active Profile</label>
            <div class="btn-group">
              <button id="openIvacBtn" type="button" class="chip">Open IVAC</button>
              <button id="fillPageBtn" type="button" class="chip chip-emerald">Fill Form</button>
            </div>
          </div>
          <select id="profileSelect"></select>
          <div class="meta-line" id="profileMeta">Ready</div>
        </div>

        <div class="card">
          <div class="row">
            <span class="lbl" id="lblPortalConn">IVAC Portal Tab</span>
            <span class="status-pill" id="portalConnBadge">Checking...</span>
          </div>
          <div class="row mt-6">
            <span class="lbl" id="lblStage">Status</span>
            <strong id="stageText" class="stage-val">Idle · Ready</strong>
          </div>
          <div class="bar" id="segBar"></div>
          <div class="controls mt-8">
            <button id="startBtn" type="button" class="btn btn-run">START</button>
            <button id="pauseBtn" type="button" class="btn btn-pause">PAUSE</button>
            <button id="stopBtn" type="button" class="btn btn-stop">STOP</button>
          </div>
        </div>

        <div class="metrics">
          <div class="kpi"><span id="mAttempts">0</span><small id="lblAtt">Attempts</small></div>
          <div class="kpi"><span id="mCycle">1</span><small id="lblCyc">Cycle</small></div>
          <div class="kpi"><span id="mDates">0</span><small id="lblDat">Dates</small></div>
          <div class="kpi"><span id="mNext">2s</span><small id="lblNxt">Interval</small></div>
        </div>

        <div class="card otp-mini">
          <div class="row">
            <div class="otp-meta">
              <span class="dot" id="runOtpDot"></span>
              <span id="runOtpStatus">Android OTP Sync active</span>
            </div>
            <button id="runSyncOtpBtn" type="button" class="chip">Sync</button>
          </div>
          <div class="otp-code-row hidden" id="runOtpRow">
            <strong id="runOtpVal">------</strong>
            <div class="btn-group">
              <button id="runCopyOtpBtn" type="button" class="chip">Copy</button>
              <button id="runFillOtpBtn" type="button" class="chip chip-emerald">Fill Tab</button>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="row">
            <span class="lbl" id="lblLog">Activity Log</span>
            <button id="clearLogBtn" type="button" class="chip">Clear</button>
          </div>
          <pre id="logBox"></pre>
        </div>
      </section>

      <!-- TAB 2: PROFILES -->
      <section class="panel" id="panel-profiles">
        <div class="row">
          <span class="section-title" id="lblProfilesHeading">Saved Profiles</span>
          <button id="addProfileBtn" type="button" class="chip chip-emerald">+ New Profile</button>
        </div>

        <div class="search-row">
          <input type="text" id="profileSearch" placeholder="Search profile, name, BGDR, phone..." autocomplete="off" />
        </div>

        <!-- Profile Editor (opens right at top so it is always immediately visible) -->
        <div id="profileEditor" class="card editor-card hidden">
          <div class="row mb-6">
            <strong id="editorTitle">Edit Profile</strong>
            <button id="closeEditorBtn" type="button" class="chip">Close</button>
          </div>
          <input type="hidden" id="editId" />

          <!-- Full-width Main Applicant Full Name + Inline PDF #1 Upload (matches Web App) -->
          <div class="mb-6">
            <label class="field-lbl" id="lblEdName" for="edName">Main Applicant Full Name</label>
            <div class="name-pdf-group" id="mainPdfGroup">
              <input type="text" id="edName" placeholder="Enter name or upload PDF #1" />
              <button type="button" id="uploadMainPdfBtn" class="inline-pdf-btn" title="Upload Main Person PDF #1 to auto-fill">
                📄 <span id="lblUploadMainPdf">Upload PDF #1</span>
              </button>
              <input type="file" id="mainPdfFileInput" accept=".pdf,application/pdf" class="hidden" />
            </div>
            <div class="pdf-feedback hidden" id="mainPdfFeedback"></div>
          </div>

          <div class="grid-2">
            <div>
              <label class="field-lbl" id="lblEdLabel" for="edLabel">Profile Label</label>
              <input type="text" id="edLabel" placeholder="Person 1" />
            </div>
            <div>
              <label class="field-lbl" id="lblEdDob" for="edDob">Date of Birth</label>
              <input type="date" id="edDob" />
            </div>
            <div>
              <label class="field-lbl" id="lblEdBgdr" for="edBgdr">Webfile / BGDR No</label>
              <input type="text" id="edBgdr" placeholder="BGDR01234567" />
            </div>
            <div>
              <label class="field-lbl" id="lblEdPassport" for="edPassport">Passport No</label>
              <input type="text" id="edPassport" placeholder="A01234567" />
            </div>
            <div>
              <label class="field-lbl" id="lblEdEmail" for="edEmail">Email</label>
              <input type="email" id="edEmail" placeholder="name@gmail.com" />
            </div>
            <div>
              <label class="field-lbl" id="lblEdPhone" for="edPhone">Mobile No (OTP)</label>
              <input type="tel" id="edPhone" placeholder="017XXXXXXXX" />
            </div>
            <div>
              <label class="field-lbl" id="lblEdMission" for="edMission">Indian Mission</label>
              <select id="edMission"></select>
            </div>
            <div>
              <label class="field-lbl" id="lblEdCenter" for="edCenter">IVAC Center</label>
              <select id="edCenter"></select>
            </div>
            <div>
              <label class="field-lbl" id="lblEdVisa" for="edVisa">Visa Category</label>
              <select id="edVisa"></select>
            </div>
            <div>
              <label class="field-lbl" id="lblEdPayment" for="edPayment">Payment Method</label>
              <select id="edPayment"></select>
            </div>
            <div>
              <label class="field-lbl" id="lblEdInterval" for="edInterval">Retry Interval (sec)</label>
              <input type="number" id="edInterval" min="1" max="60" value="2" />
            </div>
            <div>
              <label class="field-lbl" id="lblEdPairing" for="edPairing">Android Pairing Code</label>
              <input type="text" id="edPairing" placeholder="ABC-123" />
            </div>
          </div>

          <div class="mt-6">
            <label class="field-lbl" id="lblEdDates" for="edDates">Preferred Dates (YYYY-MM-DD)</label>
            <div class="pair-row mb-4">
              <input type="date" id="edDatePick" />
              <button type="button" id="addDatePickBtn" class="chip chip-emerald">+ Add</button>
            </div>
            <input type="text" id="edDates" placeholder="2026-12-16, 2026-12-17, 2026-12-20" />
          </div>

          <!-- 4 Webfile PDF Slots (#1 Main + #2, #3, #4) -->
          <div class="pdf-section mt-8">
            <div class="row mb-4">
              <span class="field-lbl" style="margin:0;" id="lblPdfSection">Webfile PDFs (4 Total: #1 Main + #2, #3, #4)</span>
              <span class="hint-tag" id="pdfCountBadge">0/4 PDF</span>
            </div>
            <div id="pdfNoticeBox" class="pdf-feedback hidden mb-4"></div>
            <div id="pdfSlotsList" class="stack-xs"></div>
            <input type="file" id="slotPdfFileInput" accept=".pdf,application/pdf" class="hidden" />
          </div>

          <div class="row mt-8">
            <button id="cancelEditorBtn" type="button" class="chip">Cancel</button>
            <button id="saveProfileBtn" type="button" class="btn btn-run btn-sm">Save Profile</button>
          </div>
        </div>

        <div id="profileList" class="stack"></div>
      </section>

      <!-- TAB 3: VAULT & COOKIES -->
      <section class="panel" id="panel-vault">
        <div class="card">
          <div class="row mb-6">
            <span class="section-title" id="lblVaultTitle">Payment PIN Vault (Local)</span>
            <span class="hint-tag" id="vaultCountBadge">0 saved</span>
          </div>
          <div class="grid-2">
            <div>
              <label class="field-lbl" id="lblVaultProvider" for="vaultProvider">Provider</label>
              <select id="vaultProvider">
                <option value="bkash">bKash</option>
                <option value="nagad">Nagad</option>
                <option value="rocket">Rocket</option>
                <option value="upay">Upay</option>
                <option value="card">Card (Visa/MC)</option>
              </select>
            </div>
            <div>
              <label class="field-lbl" id="lblVaultLabel" for="vaultLabel">Label</label>
              <input type="text" id="vaultLabel" placeholder="Personal bKash" />
            </div>
            <div>
              <label class="field-lbl" id="lblVaultAcc" for="vaultAccount">Wallet / Mobile / Card No</label>
              <input type="text" id="vaultAccount" placeholder="017XXXXXXXX" />
            </div>
            <div>
              <label class="field-lbl" id="lblVaultPin" for="vaultPin">PIN / Password</label>
              <input type="password" id="vaultPin" placeholder="•••••" />
            </div>
          </div>
          <div class="grid-2 mt-6 hidden" id="vaultCardExtras">
            <div>
              <label class="field-lbl" id="lblVaultExpiry" for="vaultExpiry">Expiry (MM/YY)</label>
              <input type="text" id="vaultExpiry" placeholder="12/28" maxlength="7" />
            </div>
            <div>
              <label class="field-lbl" id="lblVaultCvv" for="vaultCvv">CVV / CVC</label>
              <input type="password" id="vaultCvv" placeholder="•••" maxlength="4" />
            </div>
          </div>
          <div class="row mt-6">
            <span class="hint" id="lblVaultHint">Stored locally inside Chrome extension storage.</span>
            <button id="saveVaultBtn" type="button" class="chip chip-emerald">+ Save</button>
          </div>
          <div class="meta-line hidden" id="vaultStatusMsg"></div>
          <div id="vaultList" class="stack mt-8"></div>
        </div>

        <div class="card">
          <div class="row mb-6">
            <span class="section-title" id="lblCookiesTitle">IVAC Session Cookies</span>
            <span class="hint-tag" id="cookieCountBadge">0 cookies</span>
          </div>
          <div class="btn-group wrap">
            <button id="fetchCookiesBtn" type="button" class="chip">Fetch IVAC</button>
            <button id="copyCookieBtn" type="button" class="chip chip-emerald">Copy JSON</button>
            <button id="importCookieBtn" type="button" class="chip">Import Below</button>
            <button id="clearCookieBtn" type="button" class="chip chip-danger">Clear IVAC</button>
          </div>
          <textarea id="cookieTextarea" rows="5" placeholder='Paste JSON cookies here or click "Fetch IVAC" to inspect...'></textarea>
          <div class="meta-line" id="cookieStatusMsg">Ready</div>
        </div>
      </section>

      <!-- TAB 4: ANDROID OTP -->
      <section class="panel" id="panel-android">
        <div class="card">
          <div class="row">
            <span class="section-title" id="lblPairing">Android OTP Pairing (2s Live)</span>
            <label class="sync-toggle">
              <input type="checkbox" id="autoOtpToggle" checked />
              <span id="lblAutoOtp">Auto Sync</span>
            </label>
          </div>
          <div class="pair-row mt-6">
            <input id="pairingInput" type="text" placeholder="ABC-123" autocomplete="off" />
            <button id="genPairBtn" type="button" class="chip">Random</button>
            <button id="savePairingBtn" type="button" class="chip chip-emerald">Save</button>
            <button id="syncNowBtn" type="button" class="chip">Sync</button>
          </div>
          <div class="otp-live">
            <div class="otp-meta">
              <span class="dot" id="otpDot"></span>
              <span id="otpStatusText">Listening every 2s...</span>
            </div>
            <div class="otp-code-row hidden" id="otpCodeRow">
              <strong id="otpCodeVal">------</strong>
              <div class="btn-group">
                <button id="copyOtpBtn" type="button" class="chip">Copy</button>
                <button id="fillOtpBtn" type="button" class="chip chip-emerald">Fill Tab</button>
              </div>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="row">
            <span class="lbl" id="lblServerToggle">Relay Server URL (Custom SMS App)</span>
            <button id="testRelayBtn" type="button" class="chip chip-emerald">Test</button>
          </div>
          <div class="pair-row mt-6">
            <input id="relayUrlInput" type="text" placeholder="https://..." autocomplete="off" />
            <button id="copyPushApiBtn" type="button" class="chip">Copy API</button>
          </div>
          <div class="meta-line mono" id="pushEndpointPreview">POST /api/otp/push</div>
        </div>

        <div class="card">
          <div class="row">
            <span class="lbl" id="lblManualOtp">Quick Manual OTP Fill (Test / Direct)</span>
          </div>
          <div class="pair-row mt-6">
            <input id="manualOtpInput" type="text" placeholder="Enter 4–8 digit OTP" maxlength="8" />
            <button id="manualFillOtpBtn" type="button" class="chip chip-emerald">Fill Active Tab</button>
          </div>
        </div>

        <div class="card">
          <div class="row">
            <span class="lbl" id="lblOtpHist">Recent OTP History</span>
            <button id="clearOtpHistBtn" type="button" class="chip">Clear</button>
          </div>
          <div id="otpHistoryList" class="stack mt-6"></div>
        </div>
      </section>

      <!-- TAB 5: SETTINGS -->
      <section class="panel" id="panel-settings">
        <div class="card stack-sm">
          <span class="section-title" id="lblAudioNotif">Audio & Automation Preferences</span>
          <div class="row">
            <label class="check-lbl"><input type="checkbox" id="soundToggle" checked /> <span id="lblSound">Alert Sound</span></label>
            <button id="testSoundBtn" type="button" class="chip">Test Beep</button>
          </div>
          <div class="row">
            <span class="lbl" id="lblVol">Volume</span>
            <input type="range" id="volRange" min="0" max="1" step="0.05" value="0.7" style="flex:1;max-width:220px;" />
            <span class="hint-tag" id="volPercent">70%</span>
          </div>
          <label class="check-lbl"><input type="checkbox" id="notifToggle" checked /> <span id="lblNotif">Desktop Browser Notifications</span></label>
          <label class="check-lbl"><input type="checkbox" id="autoFillLoadToggle" /> <span id="lblAutoFillLoad">Auto-Fill Profile when IVAC Page Opens</span></label>
          <label class="check-lbl"><input type="checkbox" id="hudToggle" checked /> <span id="lblHudToggle">Show Floating Assistant HUD on IVAC Page</span></label>
        </div>

        <div class="card stack-sm">
          <div class="row">
            <span class="section-title" id="lblTgTitle">Telegram Slot Alert Webhook</span>
            <label class="sync-toggle"><input type="checkbox" id="tgEnabledToggle" /> <span id="lblTgEnable">Enable</span></label>
          </div>
          <input type="text" id="tgTokenInput" placeholder="Bot Token (123456:ABC...)" autocomplete="off" />
          <div class="pair-row">
            <input type="text" id="tgChatInput" placeholder="Chat ID (e.g. 987654321)" autocomplete="off" />
            <button id="saveTgBtn" type="button" class="chip">Save</button>
            <button id="testTgBtn" type="button" class="chip chip-emerald">Test</button>
          </div>
          <div class="meta-line" id="tgStatusMsg">Optional instant Telegram alert when slot opens.</div>
        </div>

        <div class="card stack-sm">
          <span class="section-title" id="lblBackupTitle">Backup & Restore (JSON)</span>
          <div class="btn-group wrap">
            <button id="exportJsonBtn" type="button" class="chip chip-emerald">Export JSON Backup</button>
            <button id="importJsonBtn" type="button" class="chip">Restore JSON</button>
            <button id="openOptionsBtn" type="button" class="chip">Full Options</button>
          </div>
          <input type="file" id="importJsonFile" accept="application/json,.json" class="hidden" />
          <div class="meta-line" id="backupStatusMsg">Includes all profiles, pairing code & settings.</div>
        </div>

        <div class="card dev-card">
          <div class="dev-name">Developer: মোঃ মনিরুজ্জামান রাসেল</div>
          <div class="dev-meta">Email: 017rasel@gmail.com · WhatsApp: 01740610375</div>
        </div>
      </section>
    </main>
  </div>
  <script src="pdfParser.js"><\/script>
  <script src="popup.js"><\/script>
</body>
</html>
`),h.file(`popup.css`,`* { box-sizing: border-box; font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; }
body { margin: 0; width: 455px; height: 590px; overflow: hidden; background: #070e17; color: #f1f5f9; }
html.light body { background: #f8fafc; color: #0f172a; }
html.standalone-mode body { width: 100%; height: 100vh; }
.hidden { display: none !important; }
.shell { display: flex; flex-direction: column; height: 590px; width: 455px; }
html.standalone-mode .shell { width: 100%; max-width: 680px; height: 100vh; margin: 0 auto; }

.topbar { display: flex; justify-content: space-between; align-items: center; padding: 10px 12px 8px; background: #0a1423; border-bottom: 1px solid #1e293b; flex-shrink: 0; }
html.light .topbar { background: #ffffff; border-color: #e2e8f0; }
.brand { display: flex; align-items: center; gap: 8px; min-width: 0; }
.logo { width: 28px; height: 28px; border-radius: 7px; flex-shrink: 0; }
.brand-text { display: flex; align-items: baseline; gap: 6px; }
h1 { margin: 0; font-size: 14px; font-weight: 800; letter-spacing: -0.2px; }
.ver { font-size: 10px; font-weight: 700; color: #34d399; background: rgba(16,185,129,.12); padding: 1px 6px; border-radius: 999px; }
html.light .ver { color: #059669; background: #ecfdf5; }
.top-actions { display: flex; align-items: center; gap: 5px; }

.nav-rail { display: grid; grid-template-columns: repeat(5, 1fr); gap: 4px; padding: 7px 10px; background: #091220; border-bottom: 1px solid #1e293b; flex-shrink: 0; }
html.light .nav-rail { background: #f1f5f9; border-color: #e2e8f0; }
.nav-tab { border: 1px solid transparent; background: transparent; color: #94a3b8; border-radius: 8px; padding: 6px 3px; font-size: 11px; font-weight: 700; cursor: pointer; white-space: nowrap; text-align: center; transition: all .15s ease; }
.nav-tab:hover { background: rgba(148,163,184,.12); color: #f8fafc; }
html.light .nav-tab { color: #475569; }
html.light .nav-tab:hover { background: #e2e8f0; color: #0f172a; }
.nav-tab.active { background: linear-gradient(90deg, #059669, #0891b2); color: #ffffff; border-color: #34d399; box-shadow: 0 2px 8px rgba(16,185,129,.25); }

.power-banner { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 6px 12px; background: rgba(244,63,94,.16); border-bottom: 1px solid rgba(244,63,94,.4); font-size: 11px; color: #fda4af; flex-shrink: 0; }
html.light .power-banner { background: #fff1f2; color: #be123c; }
.guide-banner { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 6px 12px; background: rgba(16,185,129,.16); border-bottom: 1px solid rgba(16,185,129,.45); font-size: 11px; color: #a7f3d0; flex-shrink: 0; }
html.light .guide-banner { background: #ecfdf5; color: #047857; }

.content { flex: 1; overflow-y: auto; padding: 10px 12px 14px; }
.panel { display: none; flex-direction: column; gap: 9px; }
.panel.active { display: flex; }

.card { background: #0d1726; border: 1px solid #1e293b; border-radius: 10px; padding: 10px; }
html.light .card { background: #ffffff; border-color: #e2e8f0; }
.editor-card { border-color: #10b981; }
.section-title { font-size: 12px; font-weight: 700; color: #e2e8f0; }
html.light .section-title { color: #0f172a; }
.lbl { font-size: 11px; color: #94a3b8; font-weight: 600; }
html.light .lbl { color: #475569; }
.field-lbl { display: block; font-size: 10px; color: #94a3b8; font-weight: 600; margin-bottom: 3px; }
html.light .field-lbl { color: #475569; }
.meta-line { margin-top: 5px; font-size: 11px; color: #94a3b8; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
html.light .meta-line { color: #475569; }
.mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 10px; }
.hint { font-size: 10px; color: #64748b; }
.hint-tag { font-size: 10px; font-weight: 700; color: #38bdf8; background: rgba(56,189,248,.12); padding: 2px 7px; border-radius: 999px; }
html.light .hint-tag { color: #0369a1; background: #e0f2fe; }
.stage-val { font-size: 12px; color: #34d399; max-width: 240px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
html.light .stage-val { color: #059669; }

.row { display: flex; justify-content: space-between; align-items: center; gap: 6px; }
.btn-group { display: flex; align-items: center; gap: 5px; }
.wrap { flex-wrap: wrap; }
.stack { display: flex; flex-direction: column; gap: 7px; }
.stack-sm { display: flex; flex-direction: column; gap: 7px; }
.stack-xs { display: flex; flex-direction: column; gap: 5px; }
.grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 7px; }
.mt-6 { margin-top: 6px; }
.mt-8 { margin-top: 8px; }
.mb-4 { margin-bottom: 4px; }
.mb-6 { margin-bottom: 6px; }

select, input[type="text"], input[type="email"], input[type="tel"], input[type="date"], input[type="password"], input[type="number"], textarea {
  width: 100%; padding: 6px 8px; border-radius: 7px;
  background: #070e17; color: #f8fafc; border: 1px solid #334155; font-size: 12px;
  color-scheme: dark;
}
textarea { font-family: ui-monospace, monospace; font-size: 10px; margin-top: 7px; resize: vertical; }
html.light select, html.light input[type="text"], html.light input[type="email"], html.light input[type="tel"], html.light input[type="date"], html.light input[type="password"], html.light input[type="number"], html.light textarea {
  background: #f8fafc; color: #0f172a; border-color: #cbd5e1; color-scheme: light;
}
#profileSelect { margin-top: 5px; }
.pair-row { display: flex; align-items: center; gap: 5px; }
.pair-row input { flex: 1; font-family: ui-monospace, monospace; font-weight: 700; }

/* Inline Name + PDF #1 Upload Input Group (Matches Web App) */
.name-pdf-group {
  display: flex; align-items: stretch; border-radius: 8px;
  border: 1px solid #334155; background: #070e17; overflow: hidden;
  transition: border-color .15s ease, box-shadow .15s ease;
}
.name-pdf-group:focus-within { border-color: #10b981; box-shadow: 0 0 0 2px rgba(16,185,129,.2); }
html.light .name-pdf-group { background: #f8fafc; border-color: #cbd5e1; }
.name-pdf-group input[type="text"] {
  flex: 1; min-width: 0; border: none !important; border-radius: 0 !important;
  background: transparent !important; padding: 7px 9px; outline: none;
}
.inline-pdf-btn {
  flex-shrink: 0; display: inline-flex; align-items: center; gap: 5px;
  border: none; border-left: 1px solid #334155; padding: 0 10px;
  background: rgba(16,185,129,.16); color: #34d399;
  font-size: 11px; font-weight: 700; cursor: pointer; white-space: nowrap;
  transition: background .15s ease, color .15s ease;
}
.inline-pdf-btn:hover { background: #10b981; color: #04130e; }
html.light .inline-pdf-btn { border-left-color: #cbd5e1; background: #ecfdf5; color: #047857; }
html.light .inline-pdf-btn:hover { background: #059669; color: #ffffff; }
.pulse-highlight {
  animation: pulseGlow 1.2s ease-in-out infinite;
  box-shadow: 0 0 0 2px #10b981;
}
@keyframes pulseGlow {
  0%, 100% { box-shadow: 0 0 0 2px rgba(16,185,129,.85); }
  50% { box-shadow: 0 0 0 5px rgba(16,185,129,.25); }
}

.pdf-feedback {
  margin-top: 4px; font-size: 10px; font-weight: 600; padding: 4px 8px;
  border-radius: 6px; border: 1px solid rgba(16,185,129,.35);
  background: rgba(16,185,129,.1); color: #34d399;
}
.pdf-feedback.warn { border-color: rgba(245,158,11,.4); background: rgba(245,158,11,.12); color: #fbbf24; }
.pdf-feedback.err { border-color: rgba(244,63,94,.4); background: rgba(244,63,94,.12); color: #fb7185; }
html.light .pdf-feedback { background: #ecfdf5; color: #047857; }
html.light .pdf-feedback.warn { background: #fef3c7; color: #b45309; }
html.light .pdf-feedback.err { background: #fff1f2; color: #be123c; }

.pdf-section {
  border-top: 1px solid #1e293b; padding-top: 8px;
}
html.light .pdf-section { border-top-color: #e2e8f0; }
.pdf-slot {
  background: #070e17; border: 1px solid #1e293b; border-radius: 8px;
  padding: 7px 8px; display: flex; flex-direction: column; gap: 4px;
}
.pdf-slot.main-slot { border-color: rgba(16,185,129,.45); }
html.light .pdf-slot { background: #f8fafc; border-color: #e2e8f0; }
.pdf-slot-name { font-size: 11px; font-weight: 700; }
.pdf-slot-meta { font-size: 10px; color: #94a3b8; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
html.light .pdf-slot-meta { color: #475569; }

.chip { background: #111c2b; color: #cbd5e1; border: 1px solid #263448; border-radius: 999px; padding: 4px 9px; font-size: 11px; font-weight: 600; cursor: pointer; white-space: nowrap; }
.chip-xs { padding: 2px 7px; font-size: 10px; }
.chip:hover { border-color: #38bdf8; color: #ffffff; }
.chip-emerald { background: rgba(16,185,129,.18); border-color: rgba(16,185,129,.55); color: #34d399; }
.chip-emerald:hover { background: #10b981; color: #04130e; }
.chip-danger { background: rgba(244,63,94,.14); border-color: rgba(244,63,94,.45); color: #fb7185; }
.chip-danger:hover { background: #f43f5e; color: #fff; }
.chip-power.on { background: rgba(16,185,129,.2); border-color: #10b981; color: #34d399; }
.chip-power.off { background: rgba(244,63,94,.2); border-color: #f43f5e; color: #fb7185; }
html.light .chip { background: #ffffff; color: #334155; border-color: #cbd5e1; }
html.light .chip:hover { border-color: #0284c7; color: #0f172a; }
html.light .chip-emerald { background: #ecfdf5; border-color: #10b981; color: #047857; }
html.light .chip-danger { background: #fff1f2; border-color: #fb7185; color: #be123c; }

.controls { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 7px; }
.btn { border-radius: 999px; padding: 8px 6px; font-size: 11px; font-weight: 800; cursor: pointer; border: 1.5px solid transparent; }
.btn-sm { padding: 6px 14px; }
.btn:active { transform: scale(0.97); }
.btn-run { background: linear-gradient(90deg, #059669, #0d9488); color: #fff; border-color: #34d399; }
.btn-pause { background: rgba(245,158,11,.15); color: #fbbf24; border-color: #f59e0b; }
.btn-stop { background: rgba(244,63,94,.16); color: #fb7185; border-color: #f43f5e; }
html.light .btn-pause { color: #b45309; }
html.light .btn-stop { color: #be123c; }

.status-pill { font-size: 10px; font-weight: 700; padding: 2px 8px; border-radius: 999px; background: #1e293b; color: #94a3b8; }
.status-pill.ok { background: rgba(16,185,129,.18); color: #34d399; }
.status-pill.warn { background: rgba(245,158,11,.18); color: #fbbf24; }
html.light .status-pill.ok { background: #dcfce7; color: #15803d; }
html.light .status-pill.warn { background: #fef3c7; color: #b45309; }

.bar { display: grid; grid-template-columns: repeat(10, 1fr); gap: 4px; margin-top: 7px; }
.bar div { height: 6px; border-radius: 4px; background: #1e293b; }
html.light .bar div { background: #e2e8f0; }
.bar div.on { background: linear-gradient(90deg, #10b981, #06b6d4); }
.bar div.paused { background: #f59e0b; }
.bar div.stopped { background: #f43f5e; }

.metrics { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
.kpi { background: #0d1726; border: 1px solid #1e293b; border-radius: 8px; padding: 7px 4px; text-align: center; }
html.light .kpi { background: #ffffff; border-color: #e2e8f0; }
.kpi span { display: block; font-size: 15px; font-weight: 800; font-variant-numeric: tabular-nums; }
.kpi small { font-size: 10px; color: #94a3b8; }

.otp-mini { border-color: rgba(16,185,129,.35); }
.otp-live { margin-top: 8px; padding: 8px; border-radius: 8px; background: rgba(16,185,129,.08); border: 1px solid rgba(16,185,129,.3); }
html.light .otp-live { background: #f0fdf4; border-color: #86efac; }
.otp-meta { display: flex; align-items: center; gap: 6px; font-size: 11px; color: #cbd5e1; min-width: 0; }
html.light .otp-meta { color: #334155; }
.dot { width: 8px; height: 8px; border-radius: 999px; background: #22c55e; flex-shrink: 0; }
.dot.warn { background: #f59e0b; }
.dot.err { background: #f43f5e; }
.dot.off { background: #64748b; }
.otp-code-row { margin-top: 6px; display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.otp-code-row strong { font-family: ui-monospace, monospace; font-size: 18px; letter-spacing: 3px; color: #4ade80; }
html.light .otp-code-row strong { color: #15803d; }

pre { margin: 6px 0 0; max-height: 92px; overflow: auto; font-size: 10px; font-family: ui-monospace, monospace; color: #94a3b8; white-space: pre-wrap; line-height: 1.45; }
html.light pre { color: #475569; }

.item-card { background: #0d1726; border: 1px solid #1e293b; border-radius: 9px; padding: 8px 10px; display: flex; flex-direction: column; gap: 5px; }
.item-card.active-card { border-color: #10b981; box-shadow: 0 0 0 1px rgba(16,185,129,.35); }
html.light .item-card { background: #ffffff; border-color: #e2e8f0; }
.item-title { font-size: 12px; font-weight: 700; }
.item-sub { font-size: 10px; color: #94a3b8; }
html.light .item-sub { color: #475569; }

.sync-toggle, .check-lbl { display: inline-flex; align-items: center; gap: 6px; font-size: 11px; font-weight: 600; cursor: pointer; }
.dev-card { text-align: center; }
.dev-name { font-size: 12px; font-weight: 700; color: #34d399; }
html.light .dev-name { color: #059669; }
.dev-meta { font-size: 10px; color: #94a3b8; margin-top: 3px; }
`),h.file(`popup.js`,`// Slot Master Pro 3.26.0 — Complete 5-Tab Extension Popup Controller
const urlParams = new URLSearchParams(window.location.search);
const isStandaloneWindow = urlParams.get('mode') === 'window' || urlParams.get('mode') === 'tab';
if (isStandaloneWindow) {
  document.documentElement.classList.add('standalone-mode');
}

let activeTab = 'run';
let lang = 'en';
let appEnabled = true;
let ivacState = 'idle';
let attempts = 0;
let cycle = 1;
let stageLabel = 'Idle · Ready';
let soundEnabled = true;
let volume = 0.7;
let notifEnabled = true;
let autoFillOnLoad = false;
let showFloatingHud = true;

let catalog = { missions: [], visaCategories: [], paymentProviders: [] };
let profiles = [];
let activeProfileId = '';
let vaultItems = [];
let otpHistory = [];
let latestOtpRecord = null;
let relayStatus = 'idle';
let relayError = '';
let relayBaseUrl = '';
let popupPollTimer = null;
let revealedVaultIds = new Set();
let editorWebfiles = [];
let pendingPdfSlotIndex = 0;
let profileSearchTerm = '';

function $(id) {
  return document.getElementById(id);
}

function sendMsg(payload) {
  return new Promise((resolve) => {
    try {
      chrome.runtime.sendMessage(payload, (resp) => {
        if (chrome.runtime.lastError) {
          resolve({ ok: false, error: chrome.runtime.lastError.message });
          return;
        }
        resolve(resp || { ok: true });
      });
    } catch (err) {
      resolve({ ok: false, error: String(err) });
    }
  });
}

function genPairingCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out.slice(0, 3) + '-' + out.slice(3);
}

function formatBytes(bytes) {
  const n = Number(bytes || 0);
  if (n < 1024) return n + ' B';
  if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
  return (n / (1024 * 1024)).toFixed(2) + ' MB';
}

function createEmptyWebfiles() {
  return [0, 1, 2, 3].map((idx) => ({
    slotIndex: idx,
    fileId: null,
    fileName: null,
    fileSize: 0,
    fileHash: null,
    extractedName: '',
    extractedBgdr: '',
  }));
}

function normalizeWebfiles(list) {
  const base = createEmptyWebfiles();
  if (!Array.isArray(list)) return base;
  return base.map((slot) => {
    const found = list.find((x) => x && Number(x.slotIndex) === slot.slotIndex);
    return found
      ? {
          slotIndex: slot.slotIndex,
          fileId: found.fileId || null,
          fileName: found.fileName || null,
          fileSize: Number(found.fileSize || 0),
          fileHash: found.fileHash || null,
          extractedName: found.extractedName || '',
          extractedBgdr: found.extractedBgdr || '',
        }
      : slot;
  });
}

// ---- IndexedDB Local PDF Binary Store ----
const PDF_DB_NAME = 'slot_master_ext_pdfs';
const PDF_STORE_NAME = 'pdfs';

function openPdfDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(PDF_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(PDF_STORE_NAME)) {
        db.createObjectStore(PDF_STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function savePdfBlob(id, file) {
  const db = await openPdfDb();
  const ab = await file.arrayBuffer();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(PDF_STORE_NAME, 'readwrite');
    tx.objectStore(PDF_STORE_NAME).put({
      id,
      name: file.name || 'webfile.pdf',
      type: file.type || 'application/pdf',
      size: file.size || ab.byteLength,
      buffer: ab,
      savedAt: Date.now(),
    });
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
  });
}

async function getPdfRecord(id) {
  if (!id) return null;
  const db = await openPdfDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(PDF_STORE_NAME, 'readonly');
    const req = tx.objectStore(PDF_STORE_NAME).get(id);
    req.onsuccess = () => {
      const rec = req.result;
      if (!rec || !rec.buffer) {
        resolve(null);
        return;
      }
      resolve({
        ...rec,
        blob: new Blob([rec.buffer], { type: rec.type || 'application/pdf' }),
      });
    };
    req.onerror = () => reject(req.error);
  });
}

async function deletePdfRecord(id) {
  if (!id) return;
  try {
    const db = await openPdfDb();
    await new Promise((resolve) => {
      const tx = db.transaction(PDF_STORE_NAME, 'readwrite');
      tx.objectStore(PDF_STORE_NAME).delete(id);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    });
  } catch (_e) {}
}

function arrayBufferToBase64(ab) {
  const bytes = new Uint8Array(ab);
  let binary = '';
  const chunk = 8192;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

// ---- Persistent Popout Window Helper (prevents Chrome from closing popup during OS File Picker) ----
function collectEditorDraft() {
  const editorOpen = !$('profileEditor').classList.contains('hidden');
  if (!editorOpen) return null;
  return {
    id: $('editId').value.trim(),
    label: $('edLabel').value,
    applicantName: $('edName').value,
    dateOfBirth: $('edDob').value,
    bgdrNo: $('edBgdr').value,
    passportNo: $('edPassport').value,
    email: $('edEmail').value,
    phone: $('edPhone').value,
    missionId: $('edMission').value,
    centerId: $('edCenter').value,
    visaCategory: $('edVisa').value,
    paymentProvider: $('edPayment').value,
    retryIntervalSec: $('edInterval').value,
    androidPairingCode: $('edPairing').value,
    preferredDatesText: $('edDates').value,
    webfiles: editorWebfiles,
  };
}

async function openStandaloneWindow(opts) {
  const draft = collectEditorDraft();
  if (draft) {
    await chrome.storage.local.set({ pendingEditorDraft: draft });
  }
  const params = new URLSearchParams();
  params.set('mode', 'window');
  params.set('tab', opts?.tab || activeTab || 'run');
  if (opts?.wantPdf !== undefined && opts?.wantPdf !== null) {
    params.set('wantPdf', String(opts.wantPdf));
  }
  if (opts?.wantRestore) {
    params.set('wantRestore', '1');
  }
  const targetUrl = chrome.runtime.getURL('popup.html?' + params.toString());
  if (chrome.windows && chrome.windows.create) {
    chrome.windows.create({ url: targetUrl, type: 'popup', width: 510, height: 730 });
  } else {
    chrome.tabs.create({ url: targetUrl });
  }
  if (!isStandaloneWindow) {
    window.close();
  }
}

const segBar = $('segBar');
for (let i = 0; i < 10; i++) segBar.appendChild(document.createElement('div'));

function updateProgressBar() {
  const cells = segBar.children;
  const filled =
    ivacState === 'running'
      ? Math.max(2, (attempts % 10) + 1)
      : ivacState === 'paused'
      ? 5
      : ivacState === 'stopped'
      ? 2
      : 1;
  for (let i = 0; i < cells.length; i++) {
    cells[i].className =
      i < filled
        ? ivacState === 'paused'
          ? 'paused'
          : ivacState === 'stopped'
          ? 'stopped'
          : 'on'
        : '';
  }
}

let sharedAudioCtx = null;
function beep(count) {
  if (!soundEnabled) return;
  try {
    if (!sharedAudioCtx) {
      sharedAudioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (sharedAudioCtx.state === 'suspended') sharedAudioCtx.resume().catch(() => {});
    const notes = [784, 988, 1175, 1568];
    const total = Math.max(1, Math.min(notes.length, count));
    for (let i = 0; i < total; i++) {
      const start = sharedAudioCtx.currentTime + i * 0.1;
      const osc = sharedAudioCtx.createOscillator();
      const g = sharedAudioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(notes[i], start);
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(Math.max(0.01, volume * 0.35), start + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.25);
      osc.connect(g);
      g.connect(sharedAudioCtx.destination);
      osc.start(start);
      osc.stop(start + 0.27);
    }
  } catch (_e) {}
}

function renderLogs(logs) {
  const box = $('logBox');
  if (!Array.isArray(logs) || logs.length === 0) {
    box.textContent =
      lang === 'en'
        ? 'Ready. Open payment.ivacbd.com and click START or Fill Form.'
        : 'প্রস্তুত। payment.ivacbd.com খুলে START অথবা ফর্ম ফিলাপ ক্লিক করুন।';
    return;
  }
  box.textContent = logs.slice(0, 35).join('\\n');
}

async function appendLog(msg) {
  const line = \`[\${new Date().toLocaleTimeString()}] \${msg}\`;
  const store = await chrome.storage.local.get(['activityLogs']);
  const next = [line, ...(Array.isArray(store.activityLogs) ? store.activityLogs : [])].slice(0, 45);
  await chrome.storage.local.set({ activityLogs: next });
  renderLogs(next);
}

function switchTab(tabId) {
  activeTab = tabId;
  document.querySelectorAll('.nav-tab').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === tabId);
  });
  document.querySelectorAll('.panel').forEach((panel) => {
    panel.classList.toggle('active', panel.id === 'panel-' + tabId);
  });
  chrome.storage.local.set({ lastPopupTab: tabId });
  if (tabId === 'vault') refreshCookieCount();
  if (tabId === 'run') refreshPortalStatus();
}

document.querySelectorAll('.nav-tab').forEach((btn) => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

function getActiveProfile() {
  return profiles.find((p) => p.id === activeProfileId) || profiles[0] || null;
}

function getMissionObj(missionId) {
  return (catalog.missions || []).find((m) => m.id === missionId) || (catalog.missions || [])[0] || null;
}

function getCenterName(missionId, centerId) {
  const m = getMissionObj(missionId);
  const c = m?.centers?.find((x) => x.id === centerId);
  return c ? (lang === 'bn' ? c.nameBn : c.nameEn) : centerId || '';
}

function countAttachedPdfs(webfiles) {
  if (!Array.isArray(webfiles)) return 0;
  return webfiles.filter((w) => w && (w.fileId || w.fileName)).length;
}

function showMainPdfFeedback(text, kind) {
  const box = $('mainPdfFeedback');
  if (!text) {
    box.classList.add('hidden');
    return;
  }
  box.textContent = text;
  box.className = 'pdf-feedback' + (kind === 'err' ? ' err' : kind === 'warn' ? ' warn' : '');
}

function showPdfNotice(text, kind) {
  const box = $('pdfNoticeBox');
  if (!text) {
    box.classList.add('hidden');
    return;
  }
  box.textContent = text;
  box.className = 'pdf-feedback mb-4' + (kind === 'err' ? ' err' : kind === 'warn' ? ' warn' : '');
}

function renderProfileDropdown() {
  const sel = $('profileSelect');
  sel.innerHTML = '';
  profiles.forEach((p) => {
    const opt = document.createElement('option');
    opt.value = p.id;
    opt.textContent = p.applicantName ? \`\${p.label} · \${p.applicantName}\` : p.label;
    sel.appendChild(opt);
  });
  const active = getActiveProfile();
  if (active) {
    sel.value = active.id;
    activeProfileId = active.id;
    const datesCount = Array.isArray(active.preferredDates) ? active.preferredDates.length : 0;
    const pdfCount = countAttachedPdfs(active.webfiles);
    $('mDates').textContent = String(datesCount);
    $('mNext').textContent = \`\${active.retryIntervalSec || 2}s\`;
    $('profileMeta').textContent = \`\${getCenterName(active.missionId, active.centerId) || active.centerName || active.missionId} · \${active.visaCategory || 'medical'} · \${(active.paymentProvider || 'bkash').toUpperCase()} · \${pdfCount}/4 PDF\${active.bgdrNo ? ' · ' + active.bgdrNo : ''}\`;
  } else {
    $('profileMeta').textContent = lang === 'en' ? 'No profile yet — create one in Profiles tab' : 'কোনো প্রোফাইল নেই — প্রোফাইল ট্যাবে তৈরি করুন';
  }
}

function renderProfileList() {
  const wrap = $('profileList');
  wrap.innerHTML = '';
  const q = profileSearchTerm.trim().toLowerCase();
  const visible = q
    ? profiles.filter((p) => {
        const hay = [
          p.label,
          p.applicantName,
          p.bgdrNo,
          p.passportNo,
          p.phone,
          p.email,
          p.missionName,
          p.centerName,
        ]
          .join(' ')
          .toLowerCase();
        return hay.includes(q);
      })
    : profiles;

  if (visible.length === 0) {
    wrap.innerHTML = \`<div class="card meta-line">\${lang === 'en' ? 'No matching profiles found.' : 'কোনো প্রোফাইল পাওয়া যায়নি।'}</div>\`;
    return;
  }

  visible.forEach((p) => {
    const isAct = p.id === activeProfileId;
    const pdfCount = countAttachedPdfs(p.webfiles);
    const card = document.createElement('div');
    card.className = 'item-card' + (isAct ? ' active-card' : '');
    const titleRow = document.createElement('div');
    titleRow.className = 'row';
    const titleSpan = document.createElement('div');
    titleSpan.className = 'item-title';
    titleSpan.textContent = \`\${p.label}\${p.applicantName ? ' — ' + p.applicantName : ''}\`;
    const badge = document.createElement('span');
    badge.className = 'status-pill ' + (isAct ? 'ok' : '');
    badge.textContent = isAct ? (lang === 'en' ? 'ACTIVE' : 'সক্রিয়') : (p.paymentProvider || 'bkash').toUpperCase();
    titleRow.appendChild(titleSpan);
    titleRow.appendChild(badge);

    const sub = document.createElement('div');
    sub.className = 'item-sub';
    sub.textContent = \`\${getCenterName(p.missionId, p.centerId) || p.centerName || p.missionId} · \${p.visaCategory || 'medical'} · \${pdfCount}/4 PDF · \${p.bgdrNo || p.phone || (lang === 'en' ? 'No BGDR' : 'BGDR নেই')}\`;

    const actions = document.createElement('div');
    actions.className = 'btn-group wrap';

    const btnUse = document.createElement('button');
    btnUse.type = 'button';
    btnUse.className = 'chip chip-emerald';
    btnUse.textContent = lang === 'en' ? 'Use' : 'সিলেক্ট';
    btnUse.addEventListener('click', async () => {
      activeProfileId = p.id;
      await chrome.storage.local.set({ activeProfileId: p.id, activeProfile: p });
      renderProfileDropdown();
      renderProfileList();
      if (p.androidPairingCode) await applyPairingCode(p.androidPairingCode, true);
      await sendMsg({ type: 'SYNC_PROFILE_TO_TABS', profile: p });
      switchTab('run');
    });

    const btnEdit = document.createElement('button');
    btnEdit.type = 'button';
    btnEdit.className = 'chip';
    btnEdit.textContent = lang === 'en' ? 'Edit' : 'এডিট';
    btnEdit.addEventListener('click', () => openProfileEditor(p));

    const btnClone = document.createElement('button');
    btnClone.type = 'button';
    btnClone.className = 'chip';
    btnClone.textContent = lang === 'en' ? 'Clone' : 'কপি';
    btnClone.addEventListener('click', async () => {
      const copy = {
        ...p,
        id: 'profile-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
        label: p.label + ' (Copy)',
        androidPairingCode: genPairingCode(),
        webfiles: createEmptyWebfiles(),
      };
      profiles.push(copy);
      await persistProfiles();
      renderProfileDropdown();
      renderProfileList();
      await appendLog(\`Cloned profile: \${copy.label}\`);
    });

    const btnDel = document.createElement('button');
    btnDel.type = 'button';
    btnDel.className = 'chip chip-danger';
    btnDel.textContent = lang === 'en' ? 'Del' : 'মুছুন';
    btnDel.addEventListener('click', async () => {
      if (profiles.length <= 1) return;
      for (const w of p.webfiles || []) {
        if (w?.fileId) await deletePdfRecord(w.fileId);
      }
      profiles = profiles.filter((x) => x.id !== p.id);
      if (activeProfileId === p.id) activeProfileId = profiles[0]?.id || '';
      await persistProfiles();
      renderProfileDropdown();
      renderProfileList();
    });

    actions.append(btnUse, btnEdit, btnClone, btnDel);
    card.append(titleRow, sub, actions);
    wrap.appendChild(card);
  });
}

async function persistProfiles() {
  const act = getActiveProfile();
  await chrome.storage.local.set({
    savedProfiles: profiles,
    activeProfileId: act?.id || '',
    activeProfile: act || null,
  });
  if (act) await sendMsg({ type: 'SYNC_PROFILE_TO_TABS', profile: act });
}

function populateEditorCatalogSelects(selectedMissionId, selectedCenterId) {
  const mSel = $('edMission');
  mSel.innerHTML = '';
  (catalog.missions || []).forEach((m) => {
    const o = document.createElement('option');
    o.value = m.id;
    o.textContent = lang === 'bn' ? m.nameBn : m.nameEn;
    mSel.appendChild(o);
  });
  const mId = selectedMissionId || catalog.missions?.[0]?.id || 'dhaka';
  mSel.value = mId;

  const cSel = $('edCenter');
  cSel.innerHTML = '';
  const mObj = getMissionObj(mId);
  (mObj?.centers || []).forEach((c) => {
    const o = document.createElement('option');
    o.value = c.id;
    o.textContent = lang === 'bn' ? c.nameBn : c.nameEn;
    cSel.appendChild(o);
  });
  if (selectedCenterId) cSel.value = selectedCenterId;

  const vSel = $('edVisa');
  vSel.innerHTML = '';
  (catalog.visaCategories || []).forEach((v) => {
    const o = document.createElement('option');
    o.value = v.id;
    o.textContent = lang === 'bn' ? v.nameBn : v.nameEn;
    vSel.appendChild(o);
  });

  const pSel = $('edPayment');
  pSel.innerHTML = '';
  (catalog.paymentProviders || []).forEach((pp) => {
    const o = document.createElement('option');
    o.value = pp.id;
    o.textContent = lang === 'bn' ? pp.nameBn : pp.nameEn;
    pSel.appendChild(o);
  });
}

function renderPdfSlots() {
  const wrap = $('pdfSlotsList');
  wrap.innerHTML = '';
  const total = countAttachedPdfs(editorWebfiles);
  $('pdfCountBadge').textContent = \`\${total}/4 PDF\`;
  const isBn = lang === 'bn';

  editorWebfiles.forEach((slot) => {
    const num = slot.slotIndex + 1;
    const isMain = slot.slotIndex === 0;
    const hasFile = Boolean(slot.fileName);
    const hasStoredBlob = Boolean(slot.fileId);

    const card = document.createElement('div');
    card.className = 'pdf-slot' + (isMain ? ' main-slot' : '');

    const head = document.createElement('div');
    head.className = 'row';
    const title = document.createElement('span');
    title.className = 'pdf-slot-name';
    title.textContent = isMain
      ? (isBn ? \`PDF #1 (মেইন পারসন)\` : \`PDF #1 (Main Person)\`)
      : (isBn ? \`PDF #\${num} (অতিরিক্ত আবেদনকারী)\` : \`PDF #\${num} (Additional)\`);

    const upBtn = document.createElement('button');
    upBtn.type = 'button';
    upBtn.id = 'uploadSlotPdfBtn_' + slot.slotIndex;
    upBtn.className = 'chip chip-xs chip-emerald';
    upBtn.textContent = hasFile
      ? (isBn ? 'পরিবর্তন' : 'Replace')
      : (isBn ? '📄 আপলোড' : '📄 Upload');
    upBtn.addEventListener('click', () => triggerPdfPickForSlot(slot.slotIndex));

    head.append(title, upBtn);

    const meta = document.createElement('div');
    meta.className = 'pdf-slot-meta mono';
    if (hasFile) {
      const sizeStr = slot.fileSize > 0 ? ' · ' + formatBytes(slot.fileSize) : '';
      const infoStr = slot.extractedName || slot.extractedBgdr
        ? \` · \${[slot.extractedName, slot.extractedBgdr].filter(Boolean).join(' / ')}\`
        : '';
      meta.textContent = slot.fileName + sizeStr + infoStr;
    } else {
      meta.textContent = isMain
        ? (isBn ? 'উপরের নামের পাশের PDF #1 বাটন বা এখানে ক্লিক করুন' : 'Upload via Main Name button above or here')
        : (isBn ? 'খালি স্লট' : 'Empty slot');
    }

    card.append(head, meta);

    if (hasFile) {
      const btns = document.createElement('div');
      btns.className = 'btn-group wrap';

      if (hasStoredBlob) {
        const viewBtn = document.createElement('button');
        viewBtn.type = 'button';
        viewBtn.className = 'chip chip-xs';
        viewBtn.textContent = isBn ? 'দেখুন' : 'View';
        viewBtn.addEventListener('click', async () => {
          const rec = await getPdfRecord(slot.fileId).catch(() => null);
          if (!rec?.blob) {
            showPdfNotice(isBn ? 'PDF পাওয়া যায়নি — আবার আপলোড করুন।' : 'PDF not found — please re-upload.', 'err');
            return;
          }
          const url = URL.createObjectURL(rec.blob);
          chrome.tabs.create({ url });
        });

        const dlBtn = document.createElement('button');
        dlBtn.type = 'button';
        dlBtn.className = 'chip chip-xs';
        dlBtn.textContent = isBn ? 'ডাউনলোড' : 'Download';
        dlBtn.addEventListener('click', async () => {
          const rec = await getPdfRecord(slot.fileId).catch(() => null);
          if (!rec?.blob) return;
          const url = URL.createObjectURL(rec.blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = slot.fileName || \`webfile_\${num}.pdf\`;
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 1200);
        });

        const rescanBtn = document.createElement('button');
        rescanBtn.type = 'button';
        rescanBtn.className = 'chip chip-xs';
        rescanBtn.textContent = isBn ? 'রিস্ক্যান' : 'Rescan';
        rescanBtn.addEventListener('click', async () => {
          const rec = await getPdfRecord(slot.fileId).catch(() => null);
          if (!rec?.blob) return;
          await parseAndApplyPdf(slot.slotIndex, rec.blob, slot.fileName || \`webfile_\${num}.pdf\`);
        });

        const attachBtn = document.createElement('button');
        attachBtn.type = 'button';
        attachBtn.className = 'chip chip-xs chip-emerald';
        attachBtn.textContent = isBn ? 'IVAC-এ যুক্ত' : 'Attach IVAC';
        attachBtn.addEventListener('click', async () => {
          const rec = await getPdfRecord(slot.fileId).catch(() => null);
          if (!rec?.buffer) return;
          const b64 = arrayBufferToBase64(rec.buffer);
          const resp = await sendMsg({
            type: 'ATTACH_PDF_ACTIVE_TAB',
            slotIndex: slot.slotIndex,
            fileName: slot.fileName || \`webfile_\${num}.pdf\`,
            base64: b64,
          });
          showPdfNotice(
            resp.ok
              ? (isBn ? \`PDF #\${num} অ্যাক্টিভ IVAC ট্যাবে যুক্ত হয়েছে!\` : \`PDF #\${num} attached to active IVAC tab!\`)
              : (resp.error || (isBn ? 'আগে IVAC ফাইল আপলোড পেজ খুলুন।' : 'Open IVAC upload page first.')),
            resp.ok ? 'ok' : 'warn'
          );
        });

        btns.append(viewBtn, dlBtn, rescanBtn, attachBtn);
      }

      const remBtn = document.createElement('button');
      remBtn.type = 'button';
      remBtn.className = 'chip chip-xs chip-danger';
      remBtn.textContent = isBn ? 'মুছুন' : 'Remove';
      remBtn.addEventListener('click', async () => {
        if (slot.fileId) await deletePdfRecord(slot.fileId);
        editorWebfiles[slot.slotIndex] = {
          slotIndex: slot.slotIndex,
          fileId: null,
          fileName: null,
          fileSize: 0,
          fileHash: null,
          extractedName: '',
          extractedBgdr: '',
        };
        if (slot.slotIndex === 0) showMainPdfFeedback('', 'ok');
        renderPdfSlots();
      });

      btns.appendChild(remBtn);
      card.appendChild(btns);
    }

    wrap.appendChild(card);
  });
}

async function parseAndApplyPdf(slotIndex, blob, fileName) {
  const isBn = lang === 'bn';
  const num = slotIndex + 1;
  if (!window.SlotPdfParser) return;
  try {
    const info = await window.SlotPdfParser.extractApplicantFromPdfBlob(blob, fileName, catalog);
    editorWebfiles[slotIndex].extractedName = info.fullName || '';
    editorWebfiles[slotIndex].extractedBgdr = info.bgdrNo || '';

    if (slotIndex === 0) {
      if (info.fullName) $('edName').value = info.fullName;
      if (info.bgdrNo) $('edBgdr').value = info.bgdrNo;
      if (info.passportNo) $('edPassport').value = info.passportNo;
      if (info.dateOfBirth) $('edDob').value = info.dateOfBirth;
      if (info.email) $('edEmail').value = info.email;
      if (info.mobileNo) $('edPhone').value = info.mobileNo;
      if (info.matchedMissionId) {
        const prevVisa = $('edVisa').value;
        const prevPay = $('edPayment').value;
        populateEditorCatalogSelects(info.matchedMissionId, info.matchedCenterId || '');
        if (prevVisa) $('edVisa').value = prevVisa;
        if (prevPay) $('edPayment').value = prevPay;
      }
      if (info.matchedVisaCategory) {
        $('edVisa').value = info.matchedVisaCategory;
      }

      if (info.extractedCount > 0) {
        beep(2);
        const msg = isBn
          ? \`✓ PDF #1 থেকে \${info.extractedCount}টি তথ্য অটো-ফিলাপ হয়েছে\${info.bgdrNo ? ' (' + info.bgdrNo + ')' : ''}\`
          : \`✓ Auto-filled \${info.extractedCount} field(s) from PDF #1\${info.bgdrNo ? ' (' + info.bgdrNo + ')' : ''}\`;
        showMainPdfFeedback(msg, 'ok');
        showPdfNotice(msg, 'ok');
      } else {
        const msg = isBn
          ? \`PDF #1 (\${fileName}) সেভ হয়েছে। স্ক্যানড PDF হলে নাম/BGDR ম্যানুয়ালি লিখুন।\`
          : \`PDF #1 (\${fileName}) saved. If scanned PDF, fill name/BGDR manually.\`;
        showMainPdfFeedback(msg, 'warn');
        showPdfNotice(msg, 'warn');
      }
    } else {
      const summary = [info.fullName, info.bgdrNo].filter(Boolean).join(' · ');
      showPdfNotice(
        summary
          ? (isBn ? \`✓ PDF #\${num} সেভ ও স্ক্যান সম্পন্ন: \${summary}\` : \`✓ PDF #\${num} saved & parsed: \${summary}\`)
          : (isBn ? \`✓ PDF #\${num} (\${fileName}) সেভ হয়েছে।\` : \`✓ PDF #\${num} (\${fileName}) saved.\`),
        'ok'
      );
    }
    renderPdfSlots();
    await appendLog(\`PDF #\${num} saved: \${fileName}\`);
  } catch (_err) {
    showPdfNotice(isBn ? \`PDF #\${num} সেভ হয়েছে (টেক্সট পড়া যায়নি)।\` : \`PDF #\${num} saved (text unreadable).\`, 'warn');
    renderPdfSlots();
  }
}

async function handlePdfFileSelected(slotIndex, file) {
  if (!file) return;
  const isBn = lang === 'bn';
  showPdfNotice('', 'ok');

  if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
    const errText = isBn ? \`শুধুমাত্র PDF ফাইল আপলোড করা যাবে: \${file.name}\` : \`Only PDF files are allowed: \${file.name}\`;
    if (slotIndex === 0) showMainPdfFeedback(errText, 'err');
    showPdfNotice(errText, 'err');
    return;
  }

  try {
    const fileHash = window.SlotPdfParser ? await window.SlotPdfParser.computeSha256(file) : null;
    const dup = editorWebfiles.find((w) => {
      if (!w || (!w.fileId && !w.fileName)) return false;
      if (fileHash && w.fileHash && w.fileHash === fileHash) return true;
      if (!w.fileHash && w.fileName && w.fileName.toLowerCase() === file.name.toLowerCase() && w.fileSize === file.size) return true;
      return false;
    });
    if (dup) {
      const dupNum = dup.slotIndex + 1;
      const warnText = isBn
        ? \`একই PDF ২ বার দেওয়া যাবে না! "\${file.name}" ইতিমধ্যে PDF #\${dupNum}-এ আছে।\`
        : \`Duplicate blocked: "\${file.name}" is already in PDF #\${dupNum}.\`;
      if (slotIndex === 0) showMainPdfFeedback(warnText, 'warn');
      showPdfNotice(warnText, 'warn');
      return;
    }

    const oldId = editorWebfiles[slotIndex]?.fileId;
    const profileKey = $('editId').value.trim() || 'draft';
    const fileId = \`ext-pdf-\${profileKey}-\${slotIndex}-\${Date.now()}\`;
    await savePdfBlob(fileId, file);
    if (oldId) await deletePdfRecord(oldId);

    editorWebfiles[slotIndex] = {
      slotIndex,
      fileId,
      fileName: file.name,
      fileSize: file.size,
      fileHash,
      extractedName: '',
      extractedBgdr: '',
    };

    if (slotIndex === 0) {
      showMainPdfFeedback(isBn ? 'PDF #1 পড়া হচ্ছে...' : 'Reading PDF #1...', 'ok');
    }
    renderPdfSlots();
    await parseAndApplyPdf(slotIndex, file, file.name);

    // Auto-persist if editing an existing saved profile so PDF is never lost
    const existingId = $('editId').value.trim();
    if (existingId) {
      const idx = profiles.findIndex((p) => p.id === existingId);
      if (idx >= 0) {
        profiles[idx] = { ...profiles[idx], webfiles: normalizeWebfiles(editorWebfiles) };
        await persistProfiles();
        renderProfileDropdown();
        renderProfileList();
      }
    }
  } catch (_err) {
    const errText = isBn ? 'ব্রাউজার স্টোরেজে PDF সেভ করা যায়নি।' : 'Could not save PDF locally.';
    if (slotIndex === 0) showMainPdfFeedback(errText, 'err');
    showPdfNotice(errText, 'err');
  }
}

function triggerPdfPickForSlot(slotIndex) {
  if (!isStandaloneWindow) {
    openStandaloneWindow({ tab: 'profiles', wantPdf: slotIndex });
    return;
  }
  $('uploadMainPdfBtn').classList.remove('pulse-highlight');
  const slotBtn = $('uploadSlotPdfBtn_' + slotIndex);
  if (slotBtn) slotBtn.classList.remove('pulse-highlight');

  if (slotIndex === 0) {
    $('mainPdfFileInput').click();
  } else {
    pendingPdfSlotIndex = slotIndex;
    $('slotPdfFileInput').click();
  }
}

$('uploadMainPdfBtn').addEventListener('click', () => triggerPdfPickForSlot(0));
$('mainPdfFileInput').addEventListener('change', async (e) => {
  const file = e.target.files?.[0] || null;
  e.target.value = '';
  if (file) await handlePdfFileSelected(0, file);
});
$('slotPdfFileInput').addEventListener('change', async (e) => {
  const file = e.target.files?.[0] || null;
  e.target.value = '';
  if (file) await handlePdfFileSelected(pendingPdfSlotIndex, file);
});

function openProfileEditor(profile, draftOverride) {
  const isNew = !profile && !draftOverride?.id;
  $('editorTitle').textContent = isNew
    ? (lang === 'en' ? 'New Profile' : 'নতুন প্রোফাইল')
    : (lang === 'en' ? 'Edit Profile' : 'প্রোফাইল এডিট');

  const src = draftOverride || profile || {};
  $('editId').value = src.id || '';
  $('edLabel').value = src.label || \`Person \${profiles.length + 1}\`;
  $('edName').value = src.applicantName || '';
  $('edDob').value = src.dateOfBirth || '';
  $('edBgdr').value = src.bgdrNo || '';
  $('edPassport').value = src.passportNo || '';
  $('edEmail').value = src.email || '';
  $('edPhone').value = src.phone || '';
  populateEditorCatalogSelects(src.missionId || 'dhaka', src.centerId || 'dhaka-jfp');
  $('edVisa').value = src.visaCategory || 'medical';
  $('edPayment').value = src.paymentProvider || 'bkash';
  $('edInterval').value = String(src.retryIntervalSec || 2);
  $('edPairing').value = src.androidPairingCode || genPairingCode();
  $('edDates').value =
    typeof src.preferredDatesText === 'string'
      ? src.preferredDatesText
      : Array.isArray(src.preferredDates)
      ? src.preferredDates.join(', ')
      : '';

  editorWebfiles = normalizeWebfiles(src.webfiles);
  showMainPdfFeedback(
    editorWebfiles[0]?.fileName
      ? (lang === 'bn'
          ? \`সংযুক্ত PDF #1: \${editorWebfiles[0].fileName}\`
          : \`Attached PDF #1: \${editorWebfiles[0].fileName}\`)
      : '',
    'ok'
  );
  showPdfNotice('', 'ok');
  renderPdfSlots();

  $('profileEditor').classList.remove('hidden');
  $('mainScroll').scrollTop = 0;
}

$('edMission').addEventListener('change', (e) => {
  const mObj = getMissionObj(e.target.value);
  const prevVisa = $('edVisa').value;
  const prevPay = $('edPayment').value;
  populateEditorCatalogSelects(e.target.value, mObj?.centers?.[0]?.id || '');
  if (prevVisa) $('edVisa').value = prevVisa;
  if (prevPay) $('edPayment').value = prevPay;
});

$('addDatePickBtn').addEventListener('click', () => {
  const val = $('edDatePick').value.trim();
  if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(val)) return;
  const existing = $('edDates')
    .value.split(/[,\\s]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (!existing.includes(val)) existing.push(val);
  existing.sort();
  $('edDates').value = existing.join(', ');
  $('edDatePick').value = '';
});

$('profileSearch').addEventListener('input', (e) => {
  profileSearchTerm = e.target.value || '';
  renderProfileList();
});

$('addProfileBtn').addEventListener('click', () => openProfileEditor(null));
$('closeEditorBtn').addEventListener('click', () => $('profileEditor').classList.add('hidden'));
$('cancelEditorBtn').addEventListener('click', () => $('profileEditor').classList.add('hidden'));

$('saveProfileBtn').addEventListener('click', async () => {
  const existingId = $('editId').value.trim();
  const missionId = $('edMission').value || 'dhaka';
  const centerId = $('edCenter').value || '';
  const mObj = getMissionObj(missionId);
  const cObj = mObj?.centers?.find((c) => c.id === centerId);
  const dates = $('edDates')
    .value.split(/[,\\s]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const item = {
    id: existingId || 'profile-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
    label: $('edLabel').value.trim() || 'Profile',
    applicantName: $('edName').value.trim(),
    dateOfBirth: $('edDob').value.trim(),
    bgdrNo: $('edBgdr').value.trim().toUpperCase(),
    passportNo: $('edPassport').value.trim().toUpperCase(),
    email: $('edEmail').value.trim(),
    phone: $('edPhone').value.trim(),
    missionId,
    missionName: mObj?.nameEn || missionId,
    centerId,
    centerName: cObj?.nameEn || centerId,
    visaCategory: $('edVisa').value || 'medical',
    paymentProvider: $('edPayment').value || 'bkash',
    retryIntervalSec: Math.max(1, Math.min(60, Number($('edInterval').value) || 2)),
    androidPairingCode: $('edPairing').value.trim().toUpperCase() || genPairingCode(),
    preferredDates: dates,
    webfiles: normalizeWebfiles(editorWebfiles),
  };

  if (existingId) {
    profiles = profiles.map((p) => (p.id === existingId ? item : p));
  } else {
    profiles.push(item);
    activeProfileId = item.id;
  }

  await persistProfiles();
  $('profileEditor').classList.add('hidden');
  renderProfileDropdown();
  renderProfileList();
  beep(1);
  await appendLog(\`Saved profile: \${item.label}\`);
});

// ---- Vault Tab (Mobile Banking + Card Extras) ----
function updateVaultProviderExtras() {
  const isCard = $('vaultProvider').value === 'card';
  $('vaultCardExtras').classList.toggle('hidden', !isCard);
}
$('vaultProvider').addEventListener('change', updateVaultProviderExtras);

function showVaultMsg(text) {
  const el = $('vaultStatusMsg');
  if (!text) {
    el.classList.add('hidden');
    return;
  }
  el.textContent = text;
  el.classList.remove('hidden');
}

function renderVaultList() {
  const wrap = $('vaultList');
  $('vaultCountBadge').textContent = \`\${vaultItems.length} \${lang === 'en' ? 'saved' : 'টি সেভ'}\`;
  wrap.innerHTML = '';
  if (vaultItems.length === 0) {
    wrap.innerHTML = \`<div class="meta-line">\${lang === 'en' ? 'No payment credentials saved yet.' : 'এখনো কোনো পেমেন্ট পিন সেভ করা হয়নি।'}</div>\`;
    return;
  }
  vaultItems.forEach((v) => {
    const revealed = revealedVaultIds.has(v.id);
    const card = document.createElement('div');
    card.className = 'item-card';
    const top = document.createElement('div');
    top.className = 'row';
    const t = document.createElement('div');
    t.className = 'item-title';
    t.textContent = \`\${v.label} (\${(v.provider || 'bkash').toUpperCase()})\`;
    const sub = document.createElement('div');
    sub.className = 'item-sub mono';
    const cardInfo = v.provider === 'card' && (v.expiry || v.cvv)
      ? \` · Exp: \${v.expiry || '—'} · CVV: \${revealed ? (v.cvv || '—') : '•••'}\`
      : '';
    sub.textContent = \`Acc: \${v.account || '—'} · PIN: \${revealed ? (v.pin || '—') : '•••••'}\${cardInfo}\`;

    const acts = document.createElement('div');
    acts.className = 'btn-group wrap';

    const btnFill = document.createElement('button');
    btnFill.type = 'button';
    btnFill.className = 'chip chip-emerald';
    btnFill.textContent = lang === 'en' ? 'Fill Payment' : 'পেমেন্ট ফিলাপ';
    btnFill.addEventListener('click', async () => {
      const resp = await sendMsg({
        type: 'FILL_PIN_ACTIVE_TAB',
        account: v.account,
        pin: v.pin,
        expiry: v.expiry || '',
        cvv: v.cvv || '',
      });
      showVaultMsg(
        resp.ok
          ? (lang === 'bn' ? \`\${v.label} পেমেন্ট ট্যাবে ফিলাপ হয়েছে।\` : \`Filled \${v.label} on active payment tab.\`)
          : (resp.error || (lang === 'bn' ? 'আগে পেমেন্ট পেজ খুলুন।' : 'Open payment page first.'))
      );
      await appendLog(resp.ok ? \`Filled \${v.label} on active payment tab.\` : \`Fill failed: \${resp.error || 'open payment page'}\`);
    });

    const btnShow = document.createElement('button');
    btnShow.type = 'button';
    btnShow.className = 'chip';
    btnShow.textContent = revealed ? (lang === 'en' ? 'Hide' : 'লুকান') : (lang === 'en' ? 'Show' : 'দেখুন');
    btnShow.addEventListener('click', () => {
      if (revealedVaultIds.has(v.id)) revealedVaultIds.delete(v.id);
      else revealedVaultIds.add(v.id);
      renderVaultList();
    });

    const btnDel = document.createElement('button');
    btnDel.type = 'button';
    btnDel.className = 'chip chip-danger';
    btnDel.textContent = lang === 'en' ? 'Del' : 'মুছুন';
    btnDel.addEventListener('click', async () => {
      vaultItems = vaultItems.filter((x) => x.id !== v.id);
      await chrome.storage.local.set({ vaultItems });
      renderVaultList();
    });

    top.appendChild(t);
    acts.append(btnFill, btnShow, btnDel);
    card.append(top, sub, acts);
    wrap.appendChild(card);
  });
}

$('saveVaultBtn').addEventListener('click', async () => {
  const provider = $('vaultProvider').value;
  const label = $('vaultLabel').value.trim() || provider.toUpperCase();
  const account = $('vaultAccount').value.trim();
  const pin = $('vaultPin').value.trim();
  const expiry = $('vaultExpiry').value.trim();
  const cvv = $('vaultCvv').value.trim();
  if (!account && !pin) {
    showVaultMsg(lang === 'bn' ? 'আগে অ্যাকাউন্ট নম্বর বা পিন লিখুন।' : 'Enter wallet/card number or PIN first.');
    return;
  }
  vaultItems.unshift({ id: 'v-' + Date.now(), provider, label, account, pin, expiry, cvv });
  await chrome.storage.local.set({ vaultItems });
  $('vaultLabel').value = '';
  $('vaultAccount').value = '';
  $('vaultPin').value = '';
  $('vaultExpiry').value = '';
  $('vaultCvv').value = '';
  renderVaultList();
  showVaultMsg(lang === 'bn' ? \`\${label} সেভ হয়েছে!\` : \`Saved \${label}!\`);
  await appendLog(\`Saved vault credential: \${label}\`);
});

async function fetchIvacCookies() {
  let cookies = await chrome.cookies.getAll({ domain: 'ivacbd.com' });
  if (!cookies || cookies.length === 0) {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tabs[0]?.url && tabs[0].url.startsWith('http')) {
      cookies = await chrome.cookies.getAll({ url: tabs[0].url });
    }
  }
  return cookies || [];
}

async function refreshCookieCount() {
  try {
    const list = await fetchIvacCookies();
    $('cookieCountBadge').textContent = \`\${list.length} \${lang === 'en' ? 'cookies' : 'টি কুকি'}\`;
  } catch (_e) {}
}

$('fetchCookiesBtn').addEventListener('click', async () => {
  try {
    const list = await fetchIvacCookies();
    $('cookieCountBadge').textContent = \`\${list.length} \${lang === 'en' ? 'cookies' : 'টি কুকি'}\`;
    $('cookieTextarea').value = JSON.stringify(list, null, 2);
    $('cookieStatusMsg').textContent =
      list.length > 0
        ? lang === 'en' ? \`Fetched \${list.length} cookie(s).\` : \`\${list.length}টি কুকি লোড হয়েছে।\`
        : lang === 'en' ? 'No cookies found. Open payment.ivacbd.com first.' : 'কোনো কুকি পাওয়া যায়নি। আগে payment.ivacbd.com খুলুন।';
  } catch (err) {
    $('cookieStatusMsg').textContent = 'Error: ' + (err?.message || 'failed');
  }
});

$('copyCookieBtn').addEventListener('click', async () => {
  try {
    let text = $('cookieTextarea').value.trim();
    if (!text) {
      const list = await fetchIvacCookies();
      text = JSON.stringify(list, null, 2);
      $('cookieTextarea').value = text;
      $('cookieCountBadge').textContent = \`\${list.length} \${lang === 'en' ? 'cookies' : 'টি কুকি'}\`;
    }
    await navigator.clipboard.writeText(text);
    $('cookieStatusMsg').textContent = lang === 'en' ? 'Copied cookie JSON to clipboard!' : 'কুকি JSON ক্লিপবোর্ডে কপি হয়েছে!';
    await appendLog('Copied IVAC session cookies JSON.');
  } catch (_err) {
    $('cookieStatusMsg').textContent = lang === 'en' ? 'Copy blocked — select text in box and press Ctrl+C.' : 'কপি ব্লক হয়েছে — বক্স থেকে সিলেক্ট করে Ctrl+C দিন।';
  }
});

$('importCookieBtn').addEventListener('click', async () => {
  try {
    const raw = $('cookieTextarea').value.trim();
    if (!raw) {
      $('cookieStatusMsg').textContent = lang === 'en' ? 'Paste JSON cookie array into the box first.' : 'আগে নিচের বক্সে JSON কুকি পেস্ট করুন।';
      return;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) throw new Error('Expected JSON array');
    let imported = 0;
    for (const c of parsed) {
      if (!c || !c.name || !c.domain) continue;
      const cleanDomain = String(c.domain).replace(/^\\./, '');
      const url = \`https://\${cleanDomain}\${c.path || '/'}\`;
      await chrome.cookies
        .set({
          url,
          name: c.name,
          value: String(c.value ?? ''),
          domain: c.domain,
          path: c.path || '/',
          secure: c.secure !== false,
          httpOnly: Boolean(c.httpOnly),
          expirationDate: c.expirationDate || Math.floor(Date.now() / 1000) + 86400 * 7,
        })
        .then(() => { imported += 1; })
        .catch(() => {});
    }
    $('cookieStatusMsg').textContent =
      lang === 'en' ? \`Imported \${imported} cookie(s). Reload IVAC tab.\` : \`\${imported}টি কুকি ইমপোর্ট হয়েছে। IVAC ট্যাব রিলোড দিন।\`;
    await appendLog(\`Imported \${imported} cookies.\`);
    refreshCookieCount();
  } catch (_e) {
    $('cookieStatusMsg').textContent = lang === 'en' ? 'Invalid JSON format.' : 'ভুল JSON ফরম্যাট।';
  }
});

$('clearCookieBtn').addEventListener('click', async () => {
  try {
    const list = await chrome.cookies.getAll({ domain: 'ivacbd.com' });
    let removed = 0;
    for (const c of list) {
      const cleanDomain = String(c.domain).replace(/^\\./, '');
      await chrome.cookies.remove({ url: \`https://\${cleanDomain}\${c.path || '/'}\`, name: c.name }).then(() => { removed++; }).catch(() => {});
    }
    $('cookieTextarea').value = '';
    $('cookieStatusMsg').textContent =
      lang === 'en' ? \`Cleared \${removed} IVAC cookie(s).\` : \`\${removed}টি IVAC কুকি মুছে ফেলা হয়েছে।\`;
    refreshCookieCount();
  } catch (err) {
    $('cookieStatusMsg').textContent = 'Clear error: ' + (err?.message || '');
  }
});

function renderOtpUI(rec, autoOn) {
  const dotClass = !appEnabled || !autoOn
    ? 'dot off'
    : relayStatus === 'error'
    ? 'dot err'
    : relayStatus === 'connected'
    ? 'dot'
    : 'dot warn';

  $('otpDot').className = dotClass;
  $('runOtpDot').className = dotClass;

  if (rec && rec.otpCode) {
    latestOtpRecord = rec;
    const kindLbl = rec.kind === 'payment'
      ? (lang === 'en' ? 'Payment OTP' : 'পেমেন্ট OTP')
      : (lang === 'en' ? 'Login OTP' : 'লগইন OTP');
    const timeStr = rec.receivedAt ? new Date(rec.receivedAt).toLocaleTimeString() : '';
    const line = \`\${kindLbl} · \${rec.sender || 'SMS'} · \${timeStr}\`;
    $('otpStatusText').textContent = line;
    $('runOtpStatus').textContent = line;
    $('otpCodeVal').textContent = rec.otpCode;
    $('runOtpVal').textContent = rec.otpCode;
    $('otpCodeRow').classList.remove('hidden');
    $('runOtpRow').classList.remove('hidden');
  } else {
    let statusMsg;
    if (!appEnabled) statusMsg = lang === 'en' ? 'Extension is OFF' : 'এক্সটেনশন বন্ধ আছে';
    else if (!autoOn) statusMsg = lang === 'en' ? 'Auto-OTP paused' : 'অটো-OTP বন্ধ আছে';
    else if (relayStatus === 'error') statusMsg = relayError || (lang === 'en' ? 'Relay unreachable — check URL' : 'রিলে সার্ভার সংযোগ বিচ্ছিন্ন');
    else if (relayStatus === 'connected') statusMsg = lang === 'en' ? 'Connected · Listening every 2s' : 'সংযুক্ত · প্রতি ২ সেকেন্ডে চেক চলছে';
    else statusMsg = lang === 'en' ? 'Connecting to OTP relay...' : 'OTP সার্ভারের সাথে সংযোগ হচ্ছে...';

    $('otpStatusText').textContent = statusMsg;
    $('runOtpStatus').textContent = statusMsg;
    $('otpCodeRow').classList.add('hidden');
    $('runOtpRow').classList.add('hidden');
  }
}

function renderOtpHistory() {
  const wrap = $('otpHistoryList');
  wrap.innerHTML = '';
  if (!Array.isArray(otpHistory) || otpHistory.length === 0) {
    wrap.innerHTML = \`<div class="meta-line">\${lang === 'en' ? 'No OTP received yet.' : 'এখনো কোনো OTP আসেনি।'}</div>\`;
    return;
  }
  otpHistory.slice(0, 8).forEach((item) => {
    const row = document.createElement('div');
    row.className = 'item-card';
    const top = document.createElement('div');
    top.className = 'row';
    const code = document.createElement('strong');
    code.className = 'mono';
    code.style.fontSize = '14px';
    code.style.color = '#34d399';
    code.textContent = item.otpCode;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chip chip-emerald';
    btn.textContent = lang === 'en' ? 'Fill' : 'ফিল';
    btn.addEventListener('click', () => sendMsg({ type: 'FILL_OTP_ACTIVE_TAB', otpCode: item.otpCode }));
    top.append(code, btn);

    const meta = document.createElement('div');
    meta.className = 'item-sub';
    meta.textContent = \`\${item.sender || 'Android'} · \${item.kind || 'login'} · \${item.receivedAt ? new Date(item.receivedAt).toLocaleTimeString() : ''}\`;
    row.append(top, meta);
    wrap.appendChild(row);
  });
}

async function refreshPortalStatus() {
  const res = await sendMsg({ type: 'GET_PORTAL_STATUS' });
  const badge = $('portalConnBadge');
  if (res && res.connected) {
    badge.className = 'status-pill ok';
    badge.textContent = lang === 'en' ? \`Connected (\${res.count} tab)\` : \`সংযুক্ত (\${res.count} ট্যাব)\`;
  } else {
    badge.className = 'status-pill warn';
    badge.textContent = lang === 'en' ? 'Not Open' : 'খোলা নেই';
  }
}

function updatePushPreview() {
  const clean = ($('relayUrlInput').value.trim() || relayBaseUrl || '').replace(/\\/+$/, '');
  $('pushEndpointPreview').textContent = clean ? \`POST \${clean}/api/otp/push\` : 'POST /api/otp/push';
}

function applyLanguageUI() {
  const isBn = lang === 'bn';
  const isLight = document.documentElement.classList.contains('light');
  $('themeBtn').textContent = isLight ? (isBn ? 'ডার্ক' : 'Dark') : (isBn ? 'লাইট' : 'Light');
  $('popoutBtn').title = isBn ? 'বড় উইন্ডোতে খুলুন (PDF আপলোডের জন্য)' : 'Open Full Window (Stays open during PDF upload)';
  $('popoutBtn').classList.toggle('hidden', isStandaloneWindow);

  $('tabRun').textContent = isBn ? '▶ রান' : '▶ Run';
  $('tabProfiles').textContent = isBn ? '👥 প্রোফাইল' : '👥 Profiles';
  $('tabVault').textContent = isBn ? '🛡 ভল্ট' : '🛡 Vault';
  $('tabAndroid').textContent = isBn ? '📱 OTP' : '📱 OTP';
  $('tabSettings').textContent = isBn ? '⚙ সেটিংস' : '⚙ Settings';

  $('powerBtn').textContent = appEnabled ? (isBn ? 'চালু' : 'ON') : (isBn ? 'বন্ধ' : 'OFF');
  $('powerBtn').className = 'chip chip-power ' + (appEnabled ? 'on' : 'off');
  $('powerBanner').classList.toggle('hidden', appEnabled);
  $('powerBannerText').textContent = isBn
    ? 'এক্সটেনশন বন্ধ আছে। চালু করতে ডানপাশের বাটনে ক্লিক করুন।'
    : 'Extension is OFF. Turn ON to run automation & OTP sync.';
  $('powerResumeBtn').textContent = isBn ? 'চালু করুন' : 'Turn ON';

  // Run Tab
  $('lblActiveProfile').textContent = isBn ? 'সক্রিয় প্রোফাইল' : 'Active Profile';
  $('openIvacBtn').textContent = isBn ? 'IVAC খুলুন' : 'Open IVAC';
  $('fillPageBtn').textContent = isBn ? 'ফর্ম ফিলাপ' : 'Fill Form';
  $('lblPortalConn').textContent = isBn ? 'IVAC পোর্টাল ট্যাব' : 'IVAC Portal Tab';
  $('lblStage').textContent = isBn ? 'অবস্থা' : 'Status';
  $('lblAtt').textContent = isBn ? 'চেষ্টা' : 'Attempts';
  $('lblCyc').textContent = isBn ? 'সাইকেল' : 'Cycle';
  $('lblDat').textContent = isBn ? 'তারিখ' : 'Dates';
  $('lblNxt').textContent = isBn ? 'বিরতি' : 'Interval';
  $('lblLog').textContent = isBn ? 'কার্যক্রমের লগ' : 'Activity Log';
  $('clearLogBtn').textContent = isBn ? 'ক্লিয়ার' : 'Clear';
  $('runSyncOtpBtn').textContent = isBn ? 'সিঙ্ক' : 'Sync';
  $('runCopyOtpBtn').textContent = isBn ? 'কপি' : 'Copy';
  $('runFillOtpBtn').textContent = isBn ? 'ফিল ট্যাব' : 'Fill Tab';
  $('startBtn').textContent = ivacState === 'running' ? (isBn ? 'চলছে' : 'RUNNING') : (isBn ? 'স্টার্ট' : 'START');
  $('pauseBtn').textContent = isBn ? 'পজ' : 'PAUSE';
  $('stopBtn').textContent = isBn ? 'স্টপ' : 'STOP';
  $('stageText').textContent = stageLabel;

  // Profiles Tab & Editor
  $('lblProfilesHeading').textContent = isBn ? 'সেভ করা প্রোফাইলসমূহ' : 'Saved Profiles';
  $('addProfileBtn').textContent = isBn ? '+ নতুন প্রোফাইল' : '+ New Profile';
  $('profileSearch').placeholder = isBn ? 'প্রোফাইল, নাম, BGDR বা ফোন খুঁজুন...' : 'Search profile, name, BGDR, phone...';
  $('closeEditorBtn').textContent = isBn ? 'বন্ধ' : 'Close';
  $('lblEdName').textContent = isBn ? 'মেইন আবেদনকারীর পূর্ণ নাম' : 'Main Applicant Full Name';
  $('edName').placeholder = isBn ? 'নাম লিখুন বা PDF #1 আপলোড দিন' : 'Enter name or upload PDF #1';
  $('lblUploadMainPdf').textContent = isBn ? 'PDF #1 আপলোড' : 'Upload PDF #1';
  $('lblEdLabel').textContent = isBn ? 'প্রোফাইল লেবেল' : 'Profile Label';
  $('lblEdDob').textContent = isBn ? 'জন্মতারিখ' : 'Date of Birth';
  $('lblEdBgdr').textContent = isBn ? 'ওয়েবফাইল / BGDR নং' : 'Webfile / BGDR No';
  $('lblEdPassport').textContent = isBn ? 'পাসপোর্ট নং' : 'Passport No';
  $('lblEdEmail').textContent = isBn ? 'ইমেইল ঠিকানা' : 'Email';
  $('lblEdPhone').textContent = isBn ? 'মোবাইল নম্বর (OTP)' : 'Mobile No (OTP)';
  $('lblEdMission').textContent = isBn ? 'ইন্ডিয়ান মিশন' : 'Indian Mission';
  $('lblEdCenter').textContent = isBn ? 'আবেদন সেন্টার (আইভ্যাক)' : 'IVAC Center';
  $('lblEdVisa').textContent = isBn ? 'ভিসা ক্যাটাগরি' : 'Visa Category';
  $('lblEdPayment').textContent = isBn ? 'পেমেন্ট মাধ্যম' : 'Payment Method';
  $('lblEdInterval').textContent = isBn ? 'রিট্রাই বিরতি (সেকেন্ড)' : 'Retry Interval (sec)';
  $('lblEdPairing').textContent = isBn ? 'এন্ড্রোয়েড পিয়ারিং কোড' : 'Android Pairing Code';
  $('lblEdDates').textContent = isBn ? 'পছন্দের তারিখসমূহ (YYYY-MM-DD)' : 'Preferred Dates (YYYY-MM-DD)';
  $('addDatePickBtn').textContent = isBn ? '+ যুক্ত' : '+ Add';
  $('lblPdfSection').textContent = isBn ? 'ওয়েবফাইল PDF (মেইন #1 + #2, #3, #4)' : 'Webfile PDFs (4 Total: #1 Main + #2, #3, #4)';
  $('cancelEditorBtn').textContent = isBn ? 'বাতিল' : 'Cancel';
  $('saveProfileBtn').textContent = isBn ? 'প্রোফাইল সেভ করুন' : 'Save Profile';

  // Vault Tab
  $('lblVaultTitle').textContent = isBn ? 'পেমেন্ট পিন ভল্ট (লোকাল)' : 'Payment PIN Vault (Local)';
  $('lblVaultProvider').textContent = isBn ? 'মাধ্যম' : 'Provider';
  $('lblVaultLabel').textContent = isBn ? 'লেবেল' : 'Label';
  $('lblVaultAcc').textContent = isBn ? 'ওয়ালেট / মোবাইল / কার্ড নং' : 'Wallet / Mobile / Card No';
  $('lblVaultPin').textContent = isBn ? 'পিন / পাসওয়ার্ড' : 'PIN / Password';
  $('lblVaultExpiry').textContent = isBn ? 'মেয়াদ (MM/YY)' : 'Expiry (MM/YY)';
  $('lblVaultCvv').textContent = isBn ? 'CVV / CVC' : 'CVV / CVC';
  $('lblVaultHint').textContent = isBn ? 'শুধুমাত্র আপনার ব্রাউজারে লোকালি সংরক্ষিত।' : 'Stored locally inside Chrome extension storage.';
  $('saveVaultBtn').textContent = isBn ? '+ সেভ' : '+ Save';
  $('lblCookiesTitle').textContent = isBn ? 'IVAC সেশন কুকি' : 'IVAC Session Cookies';
  $('fetchCookiesBtn').textContent = isBn ? 'IVAC থেকে আনুন' : 'Fetch IVAC';
  $('copyCookieBtn').textContent = isBn ? 'JSON কপি' : 'Copy JSON';
  $('importCookieBtn').textContent = isBn ? 'নিচেরটি ইমপোর্ট' : 'Import Below';
  $('clearCookieBtn').textContent = isBn ? 'কুকি মুছুন' : 'Clear IVAC';

  // OTP Tab
  $('lblPairing').textContent = isBn ? 'এন্ড্রোয়েড OTP পিয়ারিং (২ সেকেন্ড)' : 'Android OTP Pairing (2s Live)';
  $('lblAutoOtp').textContent = isBn ? 'অটো সিঙ্ক' : 'Auto Sync';
  $('genPairBtn').textContent = isBn ? 'নতুন কোড' : 'Random';
  $('savePairingBtn').textContent = isBn ? 'সেভ' : 'Save';
  $('syncNowBtn').textContent = isBn ? 'সিঙ্ক' : 'Sync';
  $('copyOtpBtn').textContent = isBn ? 'কপি' : 'Copy';
  $('fillOtpBtn').textContent = isBn ? 'ফিল ট্যাব' : 'Fill Tab';
  $('lblServerToggle').textContent = isBn ? 'রিলে সার্ভার URL (SMS অ্যাপ)' : 'Relay Server URL (Custom SMS App)';
  $('testRelayBtn').textContent = isBn ? 'টেস্ট' : 'Test';
  $('copyPushApiBtn').textContent = isBn ? 'API কপি' : 'Copy API';
  $('lblManualOtp').textContent = isBn ? 'ম্যানুয়াল OTP অটো-ফিল (টেস্ট)' : 'Quick Manual OTP Fill (Test / Direct)';
  $('manualFillOtpBtn').textContent = isBn ? 'অ্যাক্টিভ ট্যাবে ফিল' : 'Fill Active Tab';
  $('lblOtpHist').textContent = isBn ? 'সর্বশেষ OTP হিস্ট্রি' : 'Recent OTP History';
  $('clearOtpHistBtn').textContent = isBn ? 'ক্লিয়ার' : 'Clear';

  // Settings Tab
  $('lblAudioNotif').textContent = isBn ? 'সাউন্ড ও অটোমেশন সেটিংস' : 'Audio & Automation Preferences';
  $('lblSound').textContent = isBn ? 'অ্যালার্ট সাউন্ড' : 'Alert Sound';
  $('testSoundBtn').textContent = isBn ? 'টেস্ট সাউন্ড' : 'Test Beep';
  $('lblVol').textContent = isBn ? 'ভলিউম' : 'Volume';
  $('lblNotif').textContent = isBn ? 'ডেস্কটপ ব্রাউজার নোটিফিকেশন' : 'Desktop Browser Notifications';
  $('lblAutoFillLoad').textContent = isBn ? 'IVAC পেজ খুললেই অটো ফর্ম ফিলাপ' : 'Auto-Fill Profile when IVAC Page Opens';
  $('lblHudToggle').textContent = isBn ? 'IVAC পেজে ফ্লোটিং অ্যাসিস্ট্যান্ট দেখাও' : 'Show Floating Assistant HUD on IVAC Page';
  $('lblTgTitle').textContent = isBn ? 'টেলিগ্রাম অ্যালার্ট ওয়েবহুক' : 'Telegram Slot Alert Webhook';
  $('lblTgEnable').textContent = isBn ? 'চালু' : 'Enable';
  $('saveTgBtn').textContent = isBn ? 'সেভ' : 'Save';
  $('testTgBtn').textContent = isBn ? 'টেস্ট' : 'Test';
  $('lblBackupTitle').textContent = isBn ? 'ব্যাকআপ ও রিস্টোর (JSON)' : 'Backup & Restore (JSON)';
  $('exportJsonBtn').textContent = isBn ? 'JSON ব্যাকআপ এক্সপোর্ট' : 'Export JSON Backup';
  $('importJsonBtn').textContent = isBn ? 'JSON রিস্টোর' : 'Restore JSON';
  $('openOptionsBtn').textContent = isBn ? 'ফুল অপশন' : 'Full Options';

  if (!$('profileEditor').classList.contains('hidden')) {
    const curM = $('edMission').value;
    const curC = $('edCenter').value;
    const curV = $('edVisa').value;
    const curP = $('edPayment').value;
    populateEditorCatalogSelects(curM, curC);
    if (curV) $('edVisa').value = curV;
    if (curP) $('edPayment').value = curP;
    renderPdfSlots();
  }

  renderProfileDropdown();
  renderProfileList();
  renderVaultList();
  renderOtpUI(latestOtpRecord, $('autoOtpToggle').checked);
  renderOtpHistory();
}

async function applyPairingCode(code, silent) {
  const cleaned = String(code || '').trim().toUpperCase();
  if (!cleaned) return;
  $('pairingInput').value = cleaned;
  const resp = await sendMsg({ type: 'SET_PAIRING_CODE', pairingCode: cleaned });
  if (!silent) {
    await appendLog(resp.ok ? \`Pairing code saved: \${cleaned}\` : \`Pairing error: \${resp.error || 'failed'}\`);
  }
}

async function initPopup() {
  const [presetProfiles, bridgeCfg, catalogJson] = await Promise.all([
    fetch(chrome.runtime.getURL('presets/profiles.json')).then((r) => r.json()).catch(() => []),
    fetch(chrome.runtime.getURL('presets/bridge.json')).then((r) => r.json()).catch(() => ({})),
    fetch(chrome.runtime.getURL('presets/catalog.json')).then((r) => r.json()).catch(() => ({ missions: [], visaCategories: [], paymentProviders: [] })),
  ]);

  catalog = catalogJson;

  const store = await chrome.storage.local.get([
    'savedProfiles',
    'activeProfileId',
    'vaultItems',
    'pairingCode',
    'relayBaseUrl',
    'autoOtpSync',
    'lastReceivedOtp',
    'otpHistory',
    'relayStatus',
    'relayError',
    'appEnabled',
    'ivacState',
    'attempts',
    'cycle',
    'stageLabel',
    'activityLogs',
    'uiLang',
    'uiTheme',
    'soundEnabled',
    'soundVolume',
    'notifEnabled',
    'autoFillOnLoad',
    'showFloatingHud',
    'telegramConfig',
    'lastPopupTab',
    'pendingEditorDraft',
  ]);

  profiles = Array.isArray(store.savedProfiles) && store.savedProfiles.length > 0
    ? store.savedProfiles.map((p) => ({ ...p, webfiles: normalizeWebfiles(p.webfiles) }))
    : (Array.isArray(presetProfiles) ? presetProfiles.map((p) => ({ ...p, webfiles: normalizeWebfiles(p.webfiles) })) : []);
  if (!store.savedProfiles && profiles.length > 0) {
    await chrome.storage.local.set({ savedProfiles: profiles });
  }

  activeProfileId = store.activeProfileId || profiles[0]?.id || '';
  vaultItems = Array.isArray(store.vaultItems) ? store.vaultItems : [];
  otpHistory = Array.isArray(store.otpHistory) ? store.otpHistory : [];

  lang = store.uiLang === 'bn' ? 'bn' : 'en';
  if (store.uiTheme === 'light') {
    document.documentElement.classList.add('light');
  }

  appEnabled = store.appEnabled !== false;
  soundEnabled = store.soundEnabled !== false;
  volume = typeof store.soundVolume === 'number' ? store.soundVolume : 0.7;
  notifEnabled = store.notifEnabled !== false;
  autoFillOnLoad = Boolean(store.autoFillOnLoad);
  showFloatingHud = store.showFloatingHud !== false;

  $('soundToggle').checked = soundEnabled;
  $('volRange').value = String(volume);
  $('volPercent').textContent = Math.round(volume * 100) + '%';
  $('notifToggle').checked = notifEnabled;
  $('autoFillLoadToggle').checked = autoFillOnLoad;
  $('hudToggle').checked = showFloatingHud;
  updateVaultProviderExtras();

  const tg = store.telegramConfig || {};
  $('tgEnabledToggle').checked = Boolean(tg.enabled);
  $('tgTokenInput').value = tg.botToken || '';
  $('tgChatInput').value = tg.chatId || '';

  ivacState = store.ivacState || 'idle';
  attempts = Number(store.attempts || 0);
  cycle = Number(store.cycle || 1);
  stageLabel = store.stageLabel || 'Idle · Ready';
  relayStatus = store.relayStatus || 'idle';
  relayError = store.relayError || '';
  latestOtpRecord = store.lastReceivedOtp || null;

  $('mAttempts').textContent = String(attempts);
  $('mCycle').textContent = String(cycle);

  const selected = getActiveProfile();
  if (selected) {
    await chrome.storage.local.set({ activeProfile: selected, activeProfileId: selected.id });
  }

  const initialCode = store.pairingCode || selected?.androidPairingCode || bridgeCfg.defaultPairingCode || '';
  relayBaseUrl = (store.relayBaseUrl || bridgeCfg.relayBaseUrl || '').replace(/\\/+$/, '');
  $('pairingInput').value = initialCode;
  $('relayUrlInput').value = relayBaseUrl;
  updatePushPreview();

  const autoOn = store.autoOtpSync !== false;
  $('autoOtpToggle').checked = autoOn;

  applyLanguageUI();
  updateProgressBar();
  renderLogs(store.activityLogs || []);
  refreshPortalStatus();

  const reqTab = urlParams.get('tab') || store.lastPopupTab;
  if (reqTab && $('panel-' + reqTab)) {
    switchTab(reqTab);
  }

  // Restore editor draft & highlight target upload button when opened in Full Window Mode
  if (isStandaloneWindow) {
    const wantPdfParam = urlParams.get('wantPdf');
    const wantRestore = urlParams.get('wantRestore') === '1';
    if (store.pendingEditorDraft) {
      openProfileEditor(null, store.pendingEditorDraft);
      await chrome.storage.local.remove(['pendingEditorDraft']);
    }
    if (wantPdfParam !== null) {
      const slotIdx = Number(wantPdfParam);
      $('windowGuideBanner').classList.remove('hidden');
      $('windowGuideText').textContent =
        lang === 'bn'
          ? \`ফুল উইন্ডো চালু আছে (ফাইল নিলে বন্ধ হবে না) — এখন PDF #\${slotIdx + 1} আপলোড বাটনে ক্লিক করুন।\`
          : \`Full Window Mode (won't close on file dialog) — click the highlighted PDF #\${slotIdx + 1} button now.\`;
      if (slotIdx === 0) {
        $('uploadMainPdfBtn').classList.add('pulse-highlight');
      } else {
        const b = $('uploadSlotPdfBtn_' + slotIdx);
        if (b) b.classList.add('pulse-highlight');
      }
    } else if (wantRestore) {
      $('windowGuideBanner').classList.remove('hidden');
      $('windowGuideText').textContent =
        lang === 'bn'
          ? 'ফুল উইন্ডো চালু আছে — এখন "JSON রিস্টোর" বাটনে ক্লিক করে ব্যাকআপ ফাইল সিলেক্ট করুন।'
          : 'Full Window Mode active — click "Restore JSON" to pick your backup file.';
      $('importJsonBtn').classList.add('pulse-highlight');
    }
  }

  if (initialCode && !store.pairingCode) {
    await applyPairingCode(initialCode, true);
  }
  if (appEnabled && autoOn) {
    sendMsg({ type: 'POLL_OTP_NOW' });
  }

  popupPollTimer = setInterval(() => {
    if (appEnabled && $('autoOtpToggle').checked) {
      sendMsg({ type: 'POLL_OTP_NOW' });
    }
  }, 2000);
}

initPopup();

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (changes.lastReceivedOtp && changes.lastReceivedOtp.newValue) {
    latestOtpRecord = changes.lastReceivedOtp.newValue;
    beep(latestOtpRecord.kind === 'payment' ? 3 : 2);
  }
  if (changes.otpHistory) {
    otpHistory = Array.isArray(changes.otpHistory.newValue) ? changes.otpHistory.newValue : [];
    renderOtpHistory();
  }
  if (changes.relayStatus) relayStatus = changes.relayStatus.newValue || 'idle';
  if (changes.relayError) relayError = changes.relayError.newValue || '';
  if (changes.appEnabled) {
    appEnabled = changes.appEnabled.newValue !== false;
    $('powerBtn').textContent = appEnabled ? (lang === 'bn' ? 'চালু' : 'ON') : (lang === 'bn' ? 'বন্ধ' : 'OFF');
    $('powerBtn').className = 'chip chip-power ' + (appEnabled ? 'on' : 'off');
    $('powerBanner').classList.toggle('hidden', appEnabled);
  }
  if (changes.ivacState) ivacState = changes.ivacState.newValue || 'idle';
  if (changes.attempts) {
    attempts = Number(changes.attempts.newValue || 0);
    $('mAttempts').textContent = String(attempts);
  }
  if (changes.cycle) {
    cycle = Number(changes.cycle.newValue || 1);
    $('mCycle').textContent = String(cycle);
  }
  if (changes.stageLabel) {
    stageLabel = changes.stageLabel.newValue || 'Idle · Ready';
    $('stageText').textContent = stageLabel;
  }
  if (changes.activityLogs) renderLogs(changes.activityLogs.newValue || []);
  updateProgressBar();
  renderOtpUI(latestOtpRecord, $('autoOtpToggle').checked);
  $('startBtn').textContent = ivacState === 'running' ? (lang === 'bn' ? 'চলছে' : 'RUNNING') : (lang === 'bn' ? 'স্টার্ট' : 'START');
});

$('popoutBtn').addEventListener('click', () => openStandaloneWindow({ tab: activeTab }));
$('dismissGuideBtn').addEventListener('click', () => $('windowGuideBanner').classList.add('hidden'));

async function setPowerState(nextOn) {
  appEnabled = nextOn;
  await sendMsg({ type: 'TOGGLE_APP_POWER', enabled: nextOn });
  applyLanguageUI();
  await appendLog(nextOn ? 'Extension powered ON.' : 'Extension powered OFF.');
}

$('powerBtn').addEventListener('click', () => setPowerState(!appEnabled));
$('powerResumeBtn').addEventListener('click', () => setPowerState(true));

$('langBtn').addEventListener('click', async () => {
  lang = lang === 'en' ? 'bn' : 'en';
  await chrome.storage.local.set({ uiLang: lang });
  applyLanguageUI();
});

$('themeBtn').addEventListener('click', async () => {
  const isLight = document.documentElement.classList.toggle('light');
  $('themeBtn').textContent = isLight ? (lang === 'bn' ? 'ডার্ক' : 'Dark') : (lang === 'bn' ? 'লাইট' : 'Light');
  await chrome.storage.local.set({ uiTheme: isLight ? 'light' : 'dark' });
});

$('profileSelect').addEventListener('change', async (e) => {
  const chosen = profiles.find((p) => p.id === e.target.value);
  if (!chosen) return;
  activeProfileId = chosen.id;
  await chrome.storage.local.set({ activeProfileId: chosen.id, activeProfile: chosen });
  renderProfileDropdown();
  renderProfileList();
  if (chosen.androidPairingCode) await applyPairingCode(chosen.androidPairingCode, true);
  await sendMsg({ type: 'SYNC_PROFILE_TO_TABS', profile: chosen });
});

$('openIvacBtn').addEventListener('click', async () => {
  await sendMsg({ type: 'OPEN_IVAC_TAB' });
});

$('fillPageBtn').addEventListener('click', async () => {
  const chosen = getActiveProfile();
  if (!chosen) return;
  const resp = await sendMsg({ type: 'FILL_PROFILE_ACTIVE_TAB', profile: chosen });
  if (resp.ok) {
    beep(1);
    await appendLog(
      lang === 'en'
        ? \`Filled \${resp.filledCount || 0} field(s) on active IVAC tab.\`
        : \`অ্যাক্টিভ IVAC ট্যাবে \${resp.filledCount || 0}টি ফিল্ড ফিলাপ হয়েছে।\`
    );
  } else {
    await appendLog(\`Open payment.ivacbd.com tab first (\${resp.error || 'no tab'}).\`);
  }
});

$('startBtn').addEventListener('click', async () => {
  if (!appEnabled) await setPowerState(true);
  const chosen = getActiveProfile();
  const pairingCode = $('pairingInput').value.trim();
  const rUrl = $('relayUrlInput').value.trim().replace(/\\/+$/, '');
  const resp = await sendMsg({
    type: 'START_ASSISTANT',
    profileId: chosen?.id || '',
    profile: chosen,
    pairingCode,
    relayBaseUrl: rUrl,
  });
  beep(1);
  if (resp.ok) {
    const tabNote = resp.portalTabs > 0
      ? \`(\${resp.portalTabs} IVAC tab connected)\`
      : '(Open payment.ivacbd.com to auto-scan)';
    await appendLog(\`Started \${chosen?.label || 'Profile'} \${tabNote}\`);
    refreshPortalStatus();
  } else {
    await appendLog(\`Start error: \${resp.error || 'unknown'}\`);
  }
});

$('pauseBtn').addEventListener('click', async () => {
  await sendMsg({ type: 'PAUSE_ASSISTANT' });
  await appendLog(lang === 'en' ? 'Workflow paused.' : 'ওয়ার্কফ্লো পজ করা হয়েছে।');
});

$('stopBtn').addEventListener('click', async () => {
  await sendMsg({ type: 'STOP_ASSISTANT' });
  await appendLog(lang === 'en' ? 'Workflow stopped.' : 'ওয়ার্কফ্লো বন্ধ করা হয়েছে।');
});

$('clearLogBtn').addEventListener('click', async () => {
  await chrome.storage.local.set({ activityLogs: [] });
  renderLogs([]);
});

$('genPairBtn').addEventListener('click', () => {
  $('pairingInput').value = genPairingCode();
});

$('savePairingBtn').addEventListener('click', async () => {
  const rUrl = $('relayUrlInput').value.trim().replace(/\\/+$/, '');
  if (rUrl) {
    relayBaseUrl = rUrl;
    await chrome.storage.local.set({ relayBaseUrl: rUrl });
    updatePushPreview();
  }
  await applyPairingCode($('pairingInput').value, false);
});

async function triggerSyncNow() {
  const rUrl = $('relayUrlInput').value.trim().replace(/\\/+$/, '');
  if (rUrl) await chrome.storage.local.set({ relayBaseUrl: rUrl });
  const code = $('pairingInput').value.trim();
  if (code) await applyPairingCode(code, true);
  const resp = await sendMsg({ type: 'POLL_OTP_NOW' });
  await appendLog(resp.ok ? 'Synced with OTP relay server.' : \`Sync error: \${resp.error || 'unreachable'}\`);
}

$('syncNowBtn').addEventListener('click', triggerSyncNow);
$('runSyncOtpBtn').addEventListener('click', triggerSyncNow);
$('relayUrlInput').addEventListener('input', updatePushPreview);

$('copyPushApiBtn').addEventListener('click', async () => {
  const clean = ($('relayUrlInput').value.trim() || relayBaseUrl || '').replace(/\\/+$/, '');
  if (!clean) return;
  try {
    await navigator.clipboard.writeText(\`\${clean}/api/otp/push\`);
    await appendLog('Copied POST /api/otp/push API URL.');
  } catch (_e) {}
});

$('testRelayBtn').addEventListener('click', async () => {
  const rUrl = $('relayUrlInput').value.trim().replace(/\\/+$/, '');
  if (!rUrl) return;
  relayBaseUrl = rUrl;
  await chrome.storage.local.set({ relayBaseUrl: rUrl });
  updatePushPreview();
  const resp = await sendMsg({ type: 'TEST_RELAY_SERVER', relayBaseUrl: rUrl });
  await appendLog(resp.ok ? 'Relay server connected!' : \`Relay failed: \${resp.error || 'HTTP error'}\`);
});

$('autoOtpToggle').addEventListener('change', async (e) => {
  const enabled = e.target.checked;
  await chrome.storage.local.set({ autoOtpSync: enabled });
  await sendMsg({ type: 'TOGGLE_AUTO_OTP', enabled });
  renderOtpUI(latestOtpRecord, enabled);
});

async function copyLatestOtp() {
  if (!latestOtpRecord?.otpCode) return;
  try {
    await navigator.clipboard.writeText(String(latestOtpRecord.otpCode));
    await appendLog(\`Copied OTP \${latestOtpRecord.otpCode}\`);
  } catch (_e) {}
}

async function fillLatestOtp() {
  if (!latestOtpRecord?.otpCode) return;
  const resp = await sendMsg({ type: 'FILL_OTP_ACTIVE_TAB', otpCode: latestOtpRecord.otpCode });
  await appendLog(resp.ok ? \`Filled OTP \${latestOtpRecord.otpCode} to tab.\` : \`Fill failed: \${resp.error || 'open IVAC/payment tab'}\`);
}

$('copyOtpBtn').addEventListener('click', copyLatestOtp);
$('runCopyOtpBtn').addEventListener('click', copyLatestOtp);
$('fillOtpBtn').addEventListener('click', fillLatestOtp);
$('runFillOtpBtn').addEventListener('click', fillLatestOtp);

$('manualFillOtpBtn').addEventListener('click', async () => {
  const code = $('manualOtpInput').value.trim();
  if (!code) return;
  const resp = await sendMsg({ type: 'FILL_OTP_ACTIVE_TAB', otpCode: code });
  if (resp.ok) beep(1);
  await appendLog(resp.ok ? \`Filled manual OTP \${code} into active tab.\` : \`Manual fill error: \${resp.error || 'open portal tab'}\`);
});

$('clearOtpHistBtn').addEventListener('click', async () => {
  otpHistory = [];
  await chrome.storage.local.set({ otpHistory: [], lastReceivedOtp: null });
  latestOtpRecord = null;
  renderOtpHistory();
  renderOtpUI(null, $('autoOtpToggle').checked);
});

$('soundToggle').addEventListener('change', async (e) => {
  soundEnabled = e.target.checked;
  await chrome.storage.local.set({ soundEnabled });
});
$('testSoundBtn').addEventListener('click', () => beep(3));
$('volRange').addEventListener('input', async (e) => {
  volume = parseFloat(e.target.value);
  $('volPercent').textContent = Math.round(volume * 100) + '%';
  await chrome.storage.local.set({ soundVolume: volume });
});
$('notifToggle').addEventListener('change', async (e) => {
  notifEnabled = e.target.checked;
  await chrome.storage.local.set({ notifEnabled });
});
$('autoFillLoadToggle').addEventListener('change', async (e) => {
  autoFillOnLoad = e.target.checked;
  await chrome.storage.local.set({ autoFillOnLoad });
  await sendMsg({ type: 'SYNC_SETTINGS_TO_TABS', autoFillOnLoad, showFloatingHud });
});
$('hudToggle').addEventListener('change', async (e) => {
  showFloatingHud = e.target.checked;
  await chrome.storage.local.set({ showFloatingHud });
  await sendMsg({ type: 'SYNC_SETTINGS_TO_TABS', autoFillOnLoad, showFloatingHud });
});

async function saveTelegramSettings() {
  const cfg = {
    enabled: $('tgEnabledToggle').checked,
    botToken: $('tgTokenInput').value.trim(),
    chatId: $('tgChatInput').value.trim(),
  };
  await chrome.storage.local.set({ telegramConfig: cfg });
  return cfg;
}

$('saveTgBtn').addEventListener('click', async () => {
  await saveTelegramSettings();
  $('tgStatusMsg').textContent = lang === 'en' ? 'Telegram settings saved.' : 'টেলিগ্রাম সেটিংস সেভ হয়েছে।';
});

$('testTgBtn').addEventListener('click', async () => {
  const cfg = await saveTelegramSettings();
  $('tgStatusMsg').textContent = lang === 'en' ? 'Sending test message...' : 'টেস্ট মেসেজ পাঠানো হচ্ছে...';
  const resp = await sendMsg({ type: 'TEST_TELEGRAM', telegramConfig: cfg });
  $('tgStatusMsg').textContent = resp.ok
    ? lang === 'en' ? 'Telegram test message sent!' : 'টেলিগ্রাম টেস্ট মেসেজ পাঠানো হয়েছে!'
    : 'Error: ' + (resp.error || 'Check Bot Token & Chat ID');
});

$('exportJsonBtn').addEventListener('click', async () => {
  const telegramConfig = await saveTelegramSettings();
  const payload = {
    app: 'Slot Master Pro 3.26.0',
    exportedAt: new Date().toISOString(),
    profiles,
    relayBaseUrl: $('relayUrlInput').value.trim(),
    pairingCode: $('pairingInput').value.trim(),
    soundEnabled,
    soundVolume: volume,
    notifEnabled,
    autoFillOnLoad,
    showFloatingHud,
    telegramConfig,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'slot-master-extension-backup.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  $('backupStatusMsg').textContent = lang === 'en' ? 'Backup JSON downloaded.' : 'ব্যাকআপ JSON ডাউনলোড হয়েছে।';
});

$('importJsonBtn').addEventListener('click', () => {
  if (!isStandaloneWindow) {
    openStandaloneWindow({ tab: 'settings', wantRestore: true });
    return;
  }
  $('importJsonBtn').classList.remove('pulse-highlight');
  $('importJsonFile').click();
});

$('importJsonFile').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (Array.isArray(data.profiles) && data.profiles.length > 0) {
      profiles = data.profiles.map((p) => ({ ...p, webfiles: normalizeWebfiles(p.webfiles) }));
      activeProfileId = profiles[0].id;
      await persistProfiles();
    }
    if (data.relayBaseUrl) {
      relayBaseUrl = String(data.relayBaseUrl).replace(/\\/+$/, '');
      $('relayUrlInput').value = relayBaseUrl;
      updatePushPreview();
      await chrome.storage.local.set({ relayBaseUrl });
    }
    if (data.pairingCode) await applyPairingCode(data.pairingCode, true);

    const restoredPrefs = {};
    if (typeof data.soundEnabled === 'boolean') {
      soundEnabled = data.soundEnabled;
      $('soundToggle').checked = soundEnabled;
      restoredPrefs.soundEnabled = soundEnabled;
    }
    if (typeof data.soundVolume === 'number') {
      volume = Math.max(0, Math.min(1, data.soundVolume));
      $('volRange').value = String(volume);
      $('volPercent').textContent = Math.round(volume * 100) + '%';
      restoredPrefs.soundVolume = volume;
    }
    if (typeof data.notifEnabled === 'boolean') {
      notifEnabled = data.notifEnabled;
      $('notifToggle').checked = notifEnabled;
      restoredPrefs.notifEnabled = notifEnabled;
    }
    if (typeof data.autoFillOnLoad === 'boolean') {
      autoFillOnLoad = data.autoFillOnLoad;
      $('autoFillLoadToggle').checked = autoFillOnLoad;
      restoredPrefs.autoFillOnLoad = autoFillOnLoad;
    }
    if (typeof data.showFloatingHud === 'boolean') {
      showFloatingHud = data.showFloatingHud;
      $('hudToggle').checked = showFloatingHud;
      restoredPrefs.showFloatingHud = showFloatingHud;
    }
    if (data.telegramConfig && typeof data.telegramConfig === 'object') {
      $('tgEnabledToggle').checked = Boolean(data.telegramConfig.enabled);
      $('tgTokenInput').value = data.telegramConfig.botToken || '';
      $('tgChatInput').value = data.telegramConfig.chatId || '';
      restoredPrefs.telegramConfig = data.telegramConfig;
    }
    if (Object.keys(restoredPrefs).length > 0) {
      await chrome.storage.local.set(restoredPrefs);
      await sendMsg({ type: 'SYNC_SETTINGS_TO_TABS', autoFillOnLoad, showFloatingHud });
    }

    renderProfileDropdown();
    renderProfileList();
    $('backupStatusMsg').textContent = lang === 'en' ? \`Restored \${profiles.length} profile(s) & settings.\` : \`\${profiles.length}টি প্রোফাইল ও সেটিংস রিস্টোর হয়েছে।\`;
  } catch (_err) {
    $('backupStatusMsg').textContent = lang === 'en' ? 'Invalid backup JSON file.' : 'সঠিক ব্যাকআপ JSON ফাইল নয়।';
  }
  e.target.value = '';
});

$('openOptionsBtn').addEventListener('click', () => {
  chrome.runtime.openOptionsPage();
});

window.addEventListener('pagehide', () => {
  if (popupPollTimer) clearInterval(popupPollTimer);
});
`),h.file(`background.js`,f(a)),h.file(`content.js`,p()),h.file(`options.html`,`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Slot Master Pro 3.26.0 — Settings</title>
  <style>
    body { font-family: system-ui, sans-serif; background: #070e17; color: #f1f5f9; padding: 28px; max-width: 640px; margin: 0 auto; }
    .card { background: #0d1624; border: 1px solid #1e293b; border-radius: 12px; padding: 18px; margin-top: 16px; }
    label { display: block; font-size: 12px; color: #94a3b8; font-weight: 600; margin-bottom: 6px; }
    input { width: 100%; box-sizing: border-box; padding: 9px 11px; border-radius: 8px; border: 1px solid #334155; background: #070e17; color: #f8fafc; font-family: monospace; font-size: 13px; margin-bottom: 12px; }
    button { border: 0; border-radius: 999px; padding: 8px 16px; font-weight: 700; cursor: pointer; background: #10b981; color: #fff; margin-right: 8px; }
    .sec { background: #1e293b; color: #e2e8f0; }
    .msg { margin-top: 10px; font-size: 12px; color: #34d399; }
  </style>
</head>
<body>
  <h2>Slot Master Pro 3.26.0 — Extension Options</h2>
  <div class="card">
    <label for="relayUrl">Android OTP Relay Base URL (Use Public ais-pre URL)</label>
    <input id="relayUrl" type="url" />
    <label for="pairingCode">Default Android Pairing Code</label>
    <input id="pairingCode" type="text" />
    <button id="saveBtn" type="button">Save &amp; Reconnect</button>
    <button id="testBtn" class="sec" type="button">Test Server</button>
    <div id="status" class="msg"></div>
  </div>
  <script src="options.js"><\/script>
</body>
</html>
`),h.file(`options.js`,`async function loadOptions() {
  const store = await chrome.storage.local.get(['relayBaseUrl', 'pairingCode']);
  const cfg = await fetch(chrome.runtime.getURL('presets/bridge.json')).then((r) => r.json()).catch(() => ({}));
  document.getElementById('relayUrl').value = store.relayBaseUrl || cfg.relayBaseUrl || '';
  document.getElementById('pairingCode').value = store.pairingCode || cfg.defaultPairingCode || '';
}

document.getElementById('saveBtn').addEventListener('click', async () => {
  const relayBaseUrl = document.getElementById('relayUrl').value.trim().replace(/\\/+$/, '');
  const pairingCode = document.getElementById('pairingCode').value.trim().toUpperCase();
  await chrome.storage.local.set({ relayBaseUrl, pairingCode, lastOtpTs: 0, lastOtpId: '' });
  chrome.runtime.sendMessage({ type: 'SET_PAIRING_CODE', pairingCode }, () => {
    void chrome.runtime.lastError;
    document.getElementById('status').textContent = 'Settings saved and OTP sync restarted.';
  });
});

document.getElementById('testBtn').addEventListener('click', () => {
  const relayBaseUrl = document.getElementById('relayUrl').value.trim().replace(/\\/+$/, '');
  document.getElementById('status').textContent = 'Testing connection...';
  chrome.runtime.sendMessage({ type: 'TEST_RELAY_SERVER', relayBaseUrl }, (res) => {
    if (chrome.runtime.lastError || !res?.ok) {
      document.getElementById('status').textContent =
        'Connection failed: ' + (res?.error || chrome.runtime.lastError?.message || 'Check URL');
      return;
    }
    document.getElementById('status').textContent = 'Connected: ' + (res.service || 'OTP Relay Online');
  });
});

loadOptions();
`),h.file(`README.md`,m()),s(await h.generateAsync({type:`blob`}),`Slot-Master-Pro-3.26.0-Chrome-Extension.zip`)}function f(e){return`const DEFAULT_RELAY_BASE_URL = '${e}';
const FAST_POLL_MS = 2000;
let fastPollTimer = null;
let isPollingNow = false;

function isPortalUrl(url) {
  if (!url || typeof url !== 'string') return false;
  return (
    url.includes('ivacbd.com') ||
    url.includes('indianvisa-bangladesh.nic.in') ||
    url.includes('bka.sh') ||
    url.includes('bkash.com') ||
    url.includes('mynagad.com') ||
    url.includes('nagad.com.bd') ||
    url.includes('sslcommerz.com') ||
    url.includes('upaybd.com') ||
    url.includes('dutchbanglabank.com')
  );
}

function isInjectableUrl(url) {
  return typeof url === 'string' && (url.startsWith('https://') || url.startsWith('http://'));
}

async function safeNotify(title, message, priority) {
  try {
    const s = await chrome.storage.local.get(['notifEnabled']);
    if (s.notifEnabled === false) return;
    chrome.notifications.create(
      {
        type: 'basic',
        iconUrl: chrome.runtime.getURL('icons/icon-128.png'),
        title: String(title || 'Slot Master Pro 3.26.0'),
        message: String(message || ''),
        priority: priority || 1,
      },
      () => {
        void chrome.runtime.lastError;
      }
    );
  } catch (_e) {}
}

function updateBadge(state) {
  try {
    if (state === 'off') {
      chrome.action.setBadgeText({ text: 'OFF' });
      chrome.action.setBadgeBackgroundColor({ color: '#e11d48' });
    } else if (state === 'running') {
      chrome.action.setBadgeText({ text: 'RUN' });
      chrome.action.setBadgeBackgroundColor({ color: '#10b981' });
    } else if (state === 'paused') {
      chrome.action.setBadgeText({ text: 'PAU' });
      chrome.action.setBadgeBackgroundColor({ color: '#f59e0b' });
    } else if (state === 'otp') {
      chrome.action.setBadgeText({ text: 'OTP' });
      chrome.action.setBadgeBackgroundColor({ color: '#06b6d4' });
    } else if (state === 'hit') {
      chrome.action.setBadgeText({ text: 'HIT' });
      chrome.action.setBadgeBackgroundColor({ color: '#16a34a' });
    } else {
      chrome.action.setBadgeText({ text: '' });
    }
  } catch (_e) {}
}

async function appendBgLog(msg) {
  try {
    const line = \`[\${new Date().toLocaleTimeString()}] \${msg}\`;
    const store = await chrome.storage.local.get(['activityLogs']);
    const next = [line, ...(Array.isArray(store.activityLogs) ? store.activityLogs : [])].slice(0, 45);
    await chrome.storage.local.set({ activityLogs: next });
  } catch (_e) {}
}

async function sendToTabWithAutoInject(tabId, message) {
  const firstTry = await new Promise((resolve) => {
    chrome.tabs.sendMessage(tabId, message, (resp) => {
      if (chrome.runtime.lastError) {
        resolve(null);
        return;
      }
      resolve(resp || { ok: true });
    });
  });
  if (firstTry) return firstTry;

  try {
    await chrome.scripting.executeScript({
      target: { tabId, allFrames: true },
      files: ['content.js'],
    });
    return await new Promise((resolve) => {
      chrome.tabs.sendMessage(tabId, message, (resp) => {
        if (chrome.runtime.lastError) {
          resolve({ ok: false, error: chrome.runtime.lastError.message });
          return;
        }
        resolve(resp || { ok: true });
      });
    });
  } catch (err) {
    return { ok: false, error: err?.message || 'Injection failed' };
  }
}

async function broadcastToPortalTabs(message) {
  try {
    const tabs = await chrome.tabs.query({});
    let delivered = 0;
    for (const tab of tabs) {
      if (!tab.id || !isPortalUrl(tab.url)) continue;
      const res = await sendToTabWithAutoInject(tab.id, message);
      if (res && res.ok !== false) delivered += 1;
    }
    return delivered;
  } catch (_e) {
    return 0;
  }
}

async function injectIntoExistingPortalTabs() {
  try {
    const tabs = await chrome.tabs.query({});
    for (const tab of tabs) {
      if (!tab.id || !isPortalUrl(tab.url)) continue;
      chrome.scripting
        .executeScript({ target: { tabId: tab.id, allFrames: true }, files: ['content.js'] })
        .catch(() => {});
    }
  } catch (_e) {}
}

async function getRelayConfig() {
  const store = await chrome.storage.local.get([
    'appEnabled',
    'pairingCode',
    'relayBaseUrl',
    'autoOtpSync',
    'lastOtpTs',
    'lastOtpId',
  ]);
  let code = store.pairingCode || '';
  let relayBaseUrl = (store.relayBaseUrl || '').replace(/\\/+$/, '');

  if (!code || !relayBaseUrl) {
    try {
      const cfg = await fetch(chrome.runtime.getURL('presets/bridge.json')).then((r) => r.json());
      if (!code && cfg.defaultPairingCode) {
        code = String(cfg.defaultPairingCode).trim().toUpperCase();
        await chrome.storage.local.set({ pairingCode: code });
      }
      if (!relayBaseUrl && cfg.relayBaseUrl) {
        relayBaseUrl = String(cfg.relayBaseUrl).trim().replace(/\\/+$/, '');
        await chrome.storage.local.set({ relayBaseUrl });
      }
    } catch (_e) {}
  }

  return {
    appEnabled: store.appEnabled !== false,
    pairingCode: code,
    relayBaseUrl: relayBaseUrl || DEFAULT_RELAY_BASE_URL,
    autoOtpSync: store.autoOtpSync !== false,
    lastOtpTs: Number(store.lastOtpTs || 0),
    lastOtpId: store.lastOtpId || '',
  };
}

function startFastPoll() {
  if (fastPollTimer) clearInterval(fastPollTimer);
  pollAndroidOtp().catch(() => {});
  fastPollTimer = setInterval(() => {
    pollAndroidOtp().catch(() => {});
  }, FAST_POLL_MS);
}

function stopFastPoll() {
  if (fastPollTimer) {
    clearInterval(fastPollTimer);
    fastPollTimer = null;
  }
}

async function ensureAlarmAndFastPoll() {
  try {
    chrome.alarms.create('otpPollKeepAlive', { periodInMinutes: 0.5 }, () => {
      if (chrome.runtime.lastError) {
        chrome.alarms.create('otpPollKeepAlive', { periodInMinutes: 1 });
      }
    });
  } catch (_e) {
    try {
      chrome.alarms.create('otpPollKeepAlive', { periodInMinutes: 1 });
    } catch (_e2) {}
  }
  const store = await chrome.storage.local.get(['appEnabled', 'autoOtpSync', 'ivacState']);
  if (store.appEnabled === false) {
    updateBadge('off');
    stopFastPoll();
    return;
  }
  if (store.ivacState) updateBadge(store.ivacState);
  if (store.autoOtpSync === false) {
    stopFastPoll();
    return;
  }
  startFastPoll();
}

chrome.runtime.onInstalled.addListener(async () => {
  await getRelayConfig();
  await ensureAlarmAndFastPoll();
  await injectIntoExistingPortalTabs();
});

chrome.runtime.onStartup.addListener(async () => {
  await ensureAlarmAndFastPoll();
  await injectIntoExistingPortalTabs();
});

async function findTargetWebTab(preferPortal) {
  const curTabs = await chrome.tabs.query({ active: true, currentWindow: true });
  if (curTabs[0]?.id && isInjectableUrl(curTabs[0].url)) {
    if (!preferPortal || isPortalUrl(curTabs[0].url)) return curTabs[0];
  }
  const normalActive = await chrome.tabs.query({ active: true, windowType: 'normal' });
  const portalNormal = normalActive.find((t) => t.id && isPortalUrl(t.url));
  if (portalNormal) return portalNormal;
  if (!preferPortal) {
    const anyNormal = normalActive.find((t) => t.id && isInjectableUrl(t.url));
    if (anyNormal) return anyNormal;
  }
  const all = await chrome.tabs.query({});
  const anyPortal = all.find((t) => t.id && isPortalUrl(t.url));
  if (anyPortal) return anyPortal;
  if (curTabs[0]?.id && isInjectableUrl(curTabs[0].url)) return curTabs[0];
  return normalActive.find((t) => t.id && isInjectableUrl(t.url)) || null;
}

async function injectOtpIntoActiveTab(otpCode) {
  const cleanOtp = String(otpCode || '').trim();
  if (!cleanOtp) return { ok: false, error: 'Empty OTP' };

  const portalHits = await broadcastToPortalTabs({ type: 'EXT_FILL_OTP', otp: cleanOtp });

  try {
    const tab = await findTargetWebTab(false);
    if (!tab?.id || !isInjectableUrl(tab.url)) {
      return portalHits > 0
        ? { ok: true, note: 'Sent to portal tabs' }
        : { ok: false, error: 'Open IVAC or bKash/Nagad tab first' };
    }
    await chrome.scripting.executeScript({
      target: { tabId: tab.id, allFrames: true },
      func: (otp) => {
        const val = String(otp || '').trim();
        if (!val) return false;
        const setVal = (el, v) => {
          const proto = Object.getPrototypeOf(el);
          const desc =
            Object.getOwnPropertyDescriptor(proto, 'value') ||
            Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
          if (desc && desc.set) desc.set.call(el, v);
          else el.value = v;
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
          el.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true }));
          el.style.outline = '2px solid #10b981';
          setTimeout(() => { el.style.outline = ''; }, 2400);
        };
        const isVis = (el) => {
          if (!el || el.disabled || el.readOnly) return false;
          const st = window.getComputedStyle(el);
          return st.display !== 'none' && st.visibility !== 'hidden' && el.offsetParent !== null;
        };
        const boxes = Array.from(document.querySelectorAll('input[maxlength="1"]')).filter(isVis);
        if (boxes.length >= 4 && boxes.length <= 8) {
          val.split('').forEach((d, idx) => { if (boxes[idx]) setVal(boxes[idx], d); });
          return true;
        }
        const sels = [
          'input[autocomplete="one-time-code"]',
          'input[name*="otp" i]',
          'input[id*="otp" i]',
          'input[placeholder*="otp" i]',
          'input[name*="verification" i]',
          'input[id*="verification" i]',
          'input[placeholder*="code" i]',
          'input[name*="code" i]',
          'input[type="tel"][maxlength="6"]',
          'input[type="number"][maxlength="6"]',
        ];
        for (const s of sels) {
          const el = Array.from(document.querySelectorAll(s)).find(isVis);
          if (el) { el.focus(); setVal(el, val); return true; }
        }
        return false;
      },
      args: [cleanOtp],
    });
    return { ok: true };
  } catch (err) {
    return portalHits > 0 ? { ok: true } : { ok: false, error: err?.message || 'Restricted tab' };
  }
}

async function fillPinOnActiveTab(account, pin, expiry, cvv) {
  try {
    const tab = await findTargetWebTab(false);
    if (!tab?.id || !isInjectableUrl(tab.url)) {
      return { ok: false, error: 'Open bKash / Nagad / Card Payment tab first' };
    }
    await chrome.scripting.executeScript({
      target: { tabId: tab.id, allFrames: true },
      func: (accVal, pinVal, expVal, cvvVal) => {
        const setVal = (el, v) => {
          const proto = Object.getPrototypeOf(el);
          const desc =
            Object.getOwnPropertyDescriptor(proto, 'value') ||
            Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
          if (desc && desc.set) desc.set.call(el, v);
          else el.value = v;
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
          el.style.outline = '2px solid #10b981';
          setTimeout(() => { el.style.outline = ''; }, 2400);
        };
        const isVis = (el) => {
          if (!el || el.disabled || el.readOnly) return false;
          const st = window.getComputedStyle(el);
          return st.display !== 'none' && st.visibility !== 'hidden' && el.offsetParent !== null;
        };
        if (accVal) {
          const accEl = Array.from(
            document.querySelectorAll(
              'input[autocomplete="cc-number"], input[name*="card" i], input[id*="card" i], input[placeholder*="card" i], input[type="tel"], input[name*="wallet" i], input[name*="mobile" i], input[name*="phone" i], input[placeholder*="01" i]'
            )
          ).find(isVis);
          if (accEl) setVal(accEl, accVal);
        }
        if (expVal) {
          const expEl = Array.from(
            document.querySelectorAll(
              'input[autocomplete="cc-exp"], input[name*="exp" i], input[id*="exp" i], input[placeholder*="MM/YY" i], input[placeholder*="expiry" i]'
            )
          ).find(isVis);
          if (expEl) setVal(expEl, expVal);
        }
        if (cvvVal) {
          const cvvEl = Array.from(
            document.querySelectorAll(
              'input[autocomplete="cc-csc"], input[name*="cvv" i], input[id*="cvv" i], input[name*="cvc" i], input[id*="cvc" i], input[placeholder*="cvv" i], input[placeholder*="cvc" i]'
            )
          ).find(isVis);
          if (cvvEl) setVal(cvvEl, cvvVal);
        }
        if (pinVal) {
          const pinEl = Array.from(
            document.querySelectorAll('input[type="password"], input[name*="pin" i], input[id*="pin" i], input[placeholder*="pin" i]')
          ).find(isVis);
          if (pinEl) { pinEl.focus(); setVal(pinEl, pinVal); }
        }
      },
      args: [String(account || ''), String(pin || ''), String(expiry || ''), String(cvv || '')],
    });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err?.message || 'Cannot access tab' };
  }
}

async function fillProfileOnActiveTab(profile) {
  try {
    const tab = await findTargetWebTab(true);
    if (!tab?.id || !isInjectableUrl(tab.url)) {
      return { ok: false, error: 'Open payment.ivacbd.com tab first' };
    }
    return await sendToTabWithAutoInject(tab.id, { type: 'EXT_FILL_PROFILE', profile });
  } catch (err) {
    return { ok: false, error: err?.message || 'Cannot access tab' };
  }
}

async function attachPdfOnActiveTab(slotIndex, fileName, base64) {
  try {
    const tab = await findTargetWebTab(true);
    if (!tab?.id || !isInjectableUrl(tab.url)) {
      return { ok: false, error: 'Open payment.ivacbd.com tab first' };
    }
    return await sendToTabWithAutoInject(tab.id, {
      type: 'EXT_ATTACH_PDF',
      slotIndex: Number(slotIndex) || 0,
      fileName: String(fileName || 'webfile.pdf'),
      base64: String(base64 || ''),
    });
  } catch (err) {
    return { ok: false, error: err?.message || 'Cannot access tab' };
  }
}

async function sendTelegramAlert(tgCfg, text) {
  if (!tgCfg || !tgCfg.botToken || !tgCfg.chatId) {
    return { ok: false, error: 'Missing Telegram Bot Token or Chat ID' };
  }
  try {
    const resp = await fetch(\`https://api.telegram.org/bot\${encodeURIComponent(tgCfg.botToken)}/sendMessage\`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: tgCfg.chatId, text }),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data.ok) {
      return { ok: false, error: data.description || \`HTTP \${resp.status}\` };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err?.message || 'Network error' };
  }
}

async function testRelayServer(urlOverride) {
  const cfg = await getRelayConfig();
  const base = (urlOverride || cfg.relayBaseUrl || DEFAULT_RELAY_BASE_URL).replace(/\\/+$/, '');
  try {
    const resp = await fetch(\`\${base}/api/otp/health\`, { cache: 'no-store' });
    const ct = (resp.headers.get('content-type') || '').toLowerCase();
    if (!resp.ok || !ct.includes('application/json')) {
      const errMsg = resp.status === 401 || resp.status === 403 || ct.includes('text/html')
        ? 'Auth required — use public ais-pre URL'
        : \`HTTP \${resp.status}\`;
      await chrome.storage.local.set({ relayStatus: 'error', relayError: errMsg });
      return { ok: false, error: errMsg };
    }
    const data = await resp.json();
    if (data && data.ok) {
      await chrome.storage.local.set({ relayStatus: 'connected', relayError: '' });
      return { ok: true, service: data.service };
    }
    return { ok: false, error: 'Invalid health response' };
  } catch (err) {
    const errMsg = err?.message || 'Network error';
    await chrome.storage.local.set({ relayStatus: 'error', relayError: errMsg });
    return { ok: false, error: errMsg };
  }
}

async function pollAndroidOtp() {
  if (isPollingNow) return { ok: true };
  isPollingNow = true;
  try {
    const cfg = await getRelayConfig();
    if (!cfg.appEnabled || !cfg.autoOtpSync || !cfg.pairingCode) return { ok: true };

    const url = \`\${cfg.relayBaseUrl}/api/otp/latest?pairingCode=\${encodeURIComponent(cfg.pairingCode)}&since=\${cfg.lastOtpTs}\`;
    const resp = await fetch(url, { cache: 'no-store' });
    const ct = (resp.headers.get('content-type') || '').toLowerCase();
    if (!resp.ok || !ct.includes('application/json')) {
      const errMsg = ct.includes('text/html')
        ? 'Relay URL redirected (use ais-pre URL)'
        : \`Relay HTTP \${resp.status}\`;
      await chrome.storage.local.set({ relayStatus: 'error', relayError: errMsg });
      return { ok: false, error: errMsg };
    }

    const data = await resp.json();
    await chrome.storage.local.set({ relayStatus: 'connected', relayError: '' });

    if (!data.ok || !Array.isArray(data.messages) || data.messages.length === 0) {
      return { ok: true };
    }

    const latest = data.messages[0];
    if (latest.id && latest.id === cfg.lastOtpId) return { ok: true };

    const nextTs = Math.max(cfg.lastOtpTs, Number(latest.receivedAt || Date.now()));
    const otpRecord = {
      id: latest.id,
      otpCode: latest.otpCode,
      sender: latest.sender || 'Android',
      kind: latest.kind || 'login',
      receivedAt: nextTs,
    };

    const prevStore = await chrome.storage.local.get(['otpHistory']);
    const prevHist = Array.isArray(prevStore.otpHistory) ? prevStore.otpHistory : [];
    const nextHist = [otpRecord, ...prevHist.filter((x) => x.id !== otpRecord.id)].slice(0, 15);

    await chrome.storage.local.set({
      lastOtpTs: nextTs,
      lastOtpId: latest.id || '',
      lastReceivedOtp: otpRecord,
      otpHistory: nextHist,
    });

    updateBadge('otp');
    setTimeout(async () => {
      const s = await chrome.storage.local.get(['appEnabled', 'ivacState']);
      updateBadge(s.appEnabled === false ? 'off' : s.ivacState || 'idle');
    }, 4500);

    await safeNotify(
      latest.kind === 'payment' ? 'Payment OTP Received' : 'Login OTP Received',
      \`OTP \${latest.otpCode} from \${latest.sender || 'Android'} — Auto-filled!\`,
      2
    );

    await appendBgLog(\`OTP \${latest.otpCode} received (\${latest.sender || 'Android'}) & filled.\`);
    await injectOtpIntoActiveTab(latest.otpCode);

    if (latest.id) {
      fetch(\`\${cfg.relayBaseUrl}/api/otp/ack\`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pairingCode: cfg.pairingCode, id: latest.id }),
      }).catch(() => {});
    }
    return { ok: true, otpCode: latest.otpCode };
  } catch (err) {
    const errMsg = err?.message || 'Network error';
    await chrome.storage.local.set({ relayStatus: 'error', relayError: errMsg });
    return { ok: false, error: errMsg };
  } finally {
    isPollingNow = false;
  }
}

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'otpPollKeepAlive') ensureAlarmAndFastPoll();
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg || !msg.type) {
    sendResponse({ ok: false, error: 'Missing message type' });
    return false;
  }

  if (msg.type === 'TOGGLE_APP_POWER') {
    (async () => {
      const enabled = Boolean(msg.enabled);
      const updates = { appEnabled: enabled };
      if (!enabled) {
        updates.ivacState = 'stopped';
        updates.stageLabel = 'Powered OFF';
        stopFastPoll();
        updateBadge('off');
      } else {
        updates.stageLabel = 'Idle · Ready';
        startFastPoll();
        updateBadge('idle');
      }
      await chrome.storage.local.set(updates);
      await broadcastToPortalTabs({ type: 'EXT_STATE_CHANGED', state: enabled ? 'idle' : 'stopped', appEnabled: enabled });
      sendResponse({ ok: true });
    })();
    return true;
  }

  if (msg.type === 'OPEN_IVAC_TAB') {
    (async () => {
      const tabs = await chrome.tabs.query({});
      const existing = tabs.find((t) => t.id && t.url && t.url.includes('ivacbd.com'));
      if (existing && existing.id) {
        await chrome.tabs.update(existing.id, { active: true });
      } else {
        await chrome.tabs.create({ url: 'https://payment.ivacbd.com/' });
      }
      sendResponse({ ok: true });
    })();
    return true;
  }

  if (msg.type === 'GET_PORTAL_STATUS') {
    (async () => {
      const tabs = await chrome.tabs.query({});
      const matching = tabs.filter((t) => t.id && isPortalUrl(t.url));
      sendResponse({ ok: true, connected: matching.length > 0, count: matching.length });
    })();
    return true;
  }

  if (msg.type === 'START_ASSISTANT') {
    (async () => {
      const updates = {
        appEnabled: true,
        ivacState: 'running',
        stageLabel: 'Running · Checking slots',
        autoOtpSync: true,
      };
      if (msg.profileId) updates.activeProfileId = msg.profileId;
      if (msg.profile) updates.activeProfile = msg.profile;
      if (msg.pairingCode) updates.pairingCode = String(msg.pairingCode).trim().toUpperCase();
      if (msg.relayBaseUrl) updates.relayBaseUrl = String(msg.relayBaseUrl).trim().replace(/\\/+$/, '');

      await chrome.storage.local.set(updates);
      updateBadge('running');
      startFastPoll();
      await safeNotify('Slot Master Pro 3.26.0', 'Assistant started with 2s live Android OTP sync.', 1);
      const portalTabs = await broadcastToPortalTabs({
        type: 'EXT_STATE_CHANGED',
        state: 'running',
        profile: msg.profile || null,
        appEnabled: true,
      });
      sendResponse({ ok: true, portalTabs });
    })();
    return true;
  }

  if (msg.type === 'PAUSE_ASSISTANT') {
    (async () => {
      await chrome.storage.local.set({ ivacState: 'paused', stageLabel: 'Paused' });
      updateBadge('paused');
      await broadcastToPortalTabs({ type: 'EXT_STATE_CHANGED', state: 'paused' });
      sendResponse({ ok: true });
    })();
    return true;
  }

  if (msg.type === 'STOP_ASSISTANT') {
    (async () => {
      await chrome.storage.local.set({ ivacState: 'stopped', stageLabel: 'Stopped' });
      updateBadge('stopped');
      await broadcastToPortalTabs({ type: 'EXT_STATE_CHANGED', state: 'stopped' });
      sendResponse({ ok: true });
    })();
    return true;
  }

  if (msg.type === 'SET_PAIRING_CODE') {
    (async () => {
      const nextCode = String(msg.pairingCode || '').trim().toUpperCase();
      await chrome.storage.local.set({ pairingCode: nextCode, lastOtpTs: 0, lastOtpId: '' });
      startFastPoll();
      const res = await pollAndroidOtp();
      sendResponse({ ok: res.ok !== false, error: res.error });
    })();
    return true;
  }

  if (msg.type === 'TEST_RELAY_SERVER') {
    testRelayServer(msg.relayBaseUrl).then((res) => sendResponse(res));
    return true;
  }

  if (msg.type === 'POLL_OTP_NOW') {
    pollAndroidOtp().then((res) => sendResponse(res));
    return true;
  }

  if (msg.type === 'TOGGLE_AUTO_OTP') {
    if (msg.enabled) startFastPoll();
    else stopFastPoll();
    sendResponse({ ok: true });
    return false;
  }

  if (msg.type === 'FILL_OTP_ACTIVE_TAB') {
    injectOtpIntoActiveTab(msg.otpCode).then((res) => sendResponse(res));
    return true;
  }

  if (msg.type === 'FILL_PIN_ACTIVE_TAB') {
    fillPinOnActiveTab(msg.account, msg.pin, msg.expiry, msg.cvv).then((res) => sendResponse(res));
    return true;
  }

  if (msg.type === 'FILL_PROFILE_ACTIVE_TAB') {
    fillProfileOnActiveTab(msg.profile).then((res) => sendResponse(res));
    return true;
  }

  if (msg.type === 'ATTACH_PDF_ACTIVE_TAB') {
    attachPdfOnActiveTab(msg.slotIndex, msg.fileName, msg.base64).then((res) => sendResponse(res));
    return true;
  }

  if (msg.type === 'SYNC_PROFILE_TO_TABS') {
    broadcastToPortalTabs({ type: 'EXT_PROFILE_UPDATED', profile: msg.profile }).then(() =>
      sendResponse({ ok: true })
    );
    return true;
  }

  if (msg.type === 'SYNC_SETTINGS_TO_TABS') {
    broadcastToPortalTabs({
      type: 'EXT_SETTINGS_UPDATED',
      autoFillOnLoad: Boolean(msg.autoFillOnLoad),
      showFloatingHud: msg.showFloatingHud !== false,
    }).then(() => sendResponse({ ok: true }));
    return true;
  }

  if (msg.type === 'TEST_TELEGRAM') {
    sendTelegramAlert(
      msg.telegramConfig,
      'Slot Master Pro 3.26.0 — Test notification from Chrome Extension!'
    ).then((res) => sendResponse(res));
    return true;
  }

  if (msg.type === 'SLOT_FOUND') {
    (async () => {
      updateBadge('hit');
      await chrome.storage.local.set({
        ivacState: 'paused',
        stageLabel: \`Slot Found: \${msg.date || 'Available'}\`,
      });
      await safeNotify(
        'Appointment Slot Found!',
        \`Date \${msg.date || 'available'} is ready on IVAC portal. Proceed to payment.\`,
        2
      );
      await appendBgLog(\`SLOT FOUND: \${msg.date || 'Available'} — Paused for payment!\`);
      const s = await chrome.storage.local.get(['telegramConfig', 'activeProfile']);
      if (s.telegramConfig?.enabled) {
        await sendTelegramAlert(
          s.telegramConfig,
          \`[SLOT FOUND] Slot Master Pro 3.26.0\\nProfile: \${s.activeProfile?.label || 'Active'}\\nDate: \${msg.date || 'Available'}\`
        );
      }
      sendResponse({ ok: true });
    })();
    return true;
  }

  sendResponse({ ok: false, error: 'Unknown action' });
  return false;
});

ensureAlarmAndFastPoll();
`}function p(){return`// Slot Master Pro 3.26.0 Content Script (IVAC & Bangladesh Payment Gateways)
(function () {
  if (window.__SLOT_MASTER_PRO_LOADED__) return;
  window.__SLOT_MASTER_PRO_LOADED__ = true;

  const isTopFrame = window === window.top;
  const isIvacSite =
    location.hostname.includes('ivacbd.com') ||
    location.hostname.includes('indianvisa-bangladesh.nic.in');

  let appEnabled = true;
  let showFloatingHud = true;
  let autoFillOnLoad = false;
  let currentState = 'idle';
  let activeProfile = null;
  let pendingOtp = null;
  let pendingOtpExpiresAt = 0;
  let checkTimer = null;
  let hudRefs = null;
  let hudHost = null;

  function setNativeValue(el, value) {
    if (!el) return;
    const proto = Object.getPrototypeOf(el);
    const desc =
      Object.getOwnPropertyDescriptor(proto, 'value') ||
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value') ||
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
    if (desc && desc.set) desc.set.call(el, value);
    else el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true }));
    el.style.outline = '2px solid #10b981';
    setTimeout(() => { el.style.outline = ''; }, 2400);
  }

  function isVisible(el) {
    if (!el || el.disabled || el.readOnly) return false;
    const style = window.getComputedStyle(el);
    return style.display !== 'none' && style.visibility !== 'hidden' && el.offsetParent !== null;
  }

  function fillOtpInDocument(rawOtp) {
    const cleanOtp = String(rawOtp || '').trim();
    if (!cleanOtp) return false;

    const singleBoxes = Array.from(document.querySelectorAll('input[maxlength="1"]')).filter(isVisible);
    if (singleBoxes.length >= 4 && singleBoxes.length <= 8) {
      cleanOtp.split('').forEach((ch, idx) => {
        if (singleBoxes[idx]) setNativeValue(singleBoxes[idx], ch);
      });
      return true;
    }

    const selectors = [
      'input[autocomplete="one-time-code"]',
      'input[name*="otp" i]',
      'input[id*="otp" i]',
      'input[placeholder*="otp" i]',
      'input[name*="verification" i]',
      'input[id*="verification" i]',
      'input[placeholder*="code" i]',
      'input[name*="code" i]',
      'input[type="tel"][maxlength="6"]',
      'input[type="number"][maxlength="6"]',
    ];
    for (const sel of selectors) {
      const input = Array.from(document.querySelectorAll(sel)).find(isVisible);
      if (input) {
        input.focus();
        setNativeValue(input, cleanOtp);
        return true;
      }
    }
    return false;
  }

  function selectBestOption(selectEl, keywords) {
    if (!selectEl || !selectEl.options || selectEl.options.length === 0) return false;
    const cleanKeys = keywords
      .filter(Boolean)
      .map((k) => String(k).toLowerCase().trim())
      .filter((k) => k.length >= 3);
    if (cleanKeys.length === 0) return false;

    for (const opt of Array.from(selectEl.options)) {
      const text = (opt.textContent || '').toLowerCase();
      const val = (opt.value || '').toLowerCase();
      if (!val || text.includes('select')) continue;
      if (cleanKeys.some((k) => text.includes(k) || val.includes(k))) {
        setNativeValue(selectEl, opt.value);
        return true;
      }
    }
    return false;
  }

  function fillProfileFields(profile) {
    if (!profile) return 0;
    let filled = 0;

    const selects = Array.from(document.querySelectorAll('select')).filter(isVisible);
    for (const sel of selects) {
      const hint = \`\${sel.name || ''} \${sel.id || ''} \${sel.getAttribute('aria-label') || ''}\`.toLowerCase();
      const firstOpt = (sel.options[0]?.textContent || '').toLowerCase();
      const ctx = \`\${hint} \${firstOpt}\`;

      if (ctx.includes('mission') || ctx.includes('high_com')) {
        if (selectBestOption(sel, [profile.missionName, profile.missionId])) filled++;
      } else if (ctx.includes('ivac') || ctx.includes('center') || ctx.includes('centre')) {
        const centerClean = String(profile.centerName || '').replace(/ivac/i, '').trim();
        if (selectBestOption(sel, [profile.centerName, centerClean, profile.centerId, profile.missionId])) filled++;
      } else if (ctx.includes('visa') || ctx.includes('type') || ctx.includes('category')) {
        if (selectBestOption(sel, [profile.visaCategory])) filled++;
      }
    }

    const fieldRules = [
      { value: profile.bgdrNo, selectors: ['input[name*="webfile" i]', 'input[id*="webfile" i]', 'input[placeholder*="BGDR" i]', 'input[name*="bgdr" i]'] },
      { value: profile.applicantName, selectors: ['input[name*="full_name" i]', 'input[name*="applicant" i]', 'input[id*="name" i]', 'input[placeholder*="Full Name" i]'] },
      { value: profile.passportNo, selectors: ['input[name*="passport" i]', 'input[id*="passport" i]', 'input[placeholder*="passport" i]'] },
      { value: profile.dateOfBirth, selectors: ['input[name*="dob" i]', 'input[name*="birth" i]', 'input[id*="dob" i]', 'input[id*="birth" i]', 'input[type="date"]'] },
      { value: profile.email, selectors: ['input[type="email"]', 'input[name*="email" i]', 'input[id*="email" i]'] },
      { value: profile.phone, selectors: ['input[type="tel"]', 'input[name*="mobile" i]', 'input[name*="phone" i]', 'input[id*="mobile" i]'] },
    ];

    for (const rule of fieldRules) {
      if (!rule.value) continue;
      for (const sel of rule.selectors) {
        const el = Array.from(document.querySelectorAll(sel)).find(isVisible);
        if (el && !el.value) {
          setNativeValue(el, String(rule.value));
          filled++;
          break;
        }
      }
    }

    return filled;
  }

  function attachPdfToFileInput(slotIndex, fileName, base64) {
    try {
      const bin = atob(String(base64 || ''));
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const file = new File([bytes], String(fileName || 'webfile.pdf'), { type: 'application/pdf' });
      const dt = new DataTransfer();
      dt.items.add(file);

      const allInputs = Array.from(document.querySelectorAll('input[type="file"]')).filter(
        (el) => !el.disabled
      );
      const pdfInputs = allInputs.filter(
        (el) => (el.accept || '').toLowerCase().includes('pdf') || (el.name || '').toLowerCase().includes('pdf') || (el.name || '').toLowerCase().includes('webfile')
      );
      const pool = pdfInputs.length > 0 ? pdfInputs : allInputs;
      if (pool.length === 0) return { ok: false, error: 'No PDF file upload input found on this page' };

      const target = pool[Number(slotIndex)] || pool[0];
      target.files = dt.files;
      target.dispatchEvent(new Event('input', { bubbles: true }));
      target.dispatchEvent(new Event('change', { bubbles: true }));
      target.style.outline = '2px solid #10b981';
      setTimeout(() => { target.style.outline = ''; }, 2800);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err?.message || 'PDF attach failed' };
    }
  }

  function checkForAvailableSlots(profile) {
    const preferred = Array.isArray(profile?.preferredDates) ? profile.preferredDates : [];
    const dateControls = Array.from(
      document.querySelectorAll('select[name*="date" i] option, select[id*="date" i] option, button[data-date], td[data-date]')
    );
    for (const el of dateControls) {
      if (el.disabled || el.classList.contains('disabled')) continue;
      const text = (el.getAttribute('data-date') || el.value || el.textContent || '').trim();
      if (!text || text.toLowerCase().includes('select')) continue;
      if (preferred.length === 0 || preferred.some((d) => text.includes(d))) {
        el.style.outline = '3px solid #10b981';
        return text;
      }
    }
    return null;
  }

  function hasHumanVerificationChallenge() {
    return Boolean(
      document.querySelector('iframe[src*="challenges.cloudflare.com"], iframe[src*="recaptcha"], .cf-turnstile')
    );
  }

  async function runCheckCycle() {
    if (!appEnabled || currentState !== 'running' || !isTopFrame) return;

    const store = await chrome.storage.local.get(['attempts', 'cycle', 'activeProfile']);
    const prof = activeProfile || store.activeProfile;
    const nextAttempts = Number(store.attempts || 0) + 1;
    const nextCycle = Math.floor((nextAttempts - 1) / Math.max(1, (prof?.preferredDates || []).length || 1)) + 1;

    if (pendingOtp && Date.now() < pendingOtpExpiresAt) {
      if (fillOtpInDocument(pendingOtp)) pendingOtp = null;
    }

    fillProfileFields(prof);

    if (hasHumanVerificationChallenge()) {
      await chrome.storage.local.set({
        attempts: nextAttempts,
        cycle: nextCycle,
        stageLabel: 'Manual Captcha Required',
      });
      updateHud(nextAttempts);
      return;
    }

    const found = checkForAvailableSlots(prof);
    if (found) {
      currentState = 'paused';
      stopLoop();
      chrome.runtime.sendMessage({ type: 'SLOT_FOUND', date: found }, () => {
        void chrome.runtime.lastError;
      });
      updateHud(nextAttempts);
      return;
    }

    const dateList = Array.isArray(prof?.preferredDates) ? prof.preferredDates : [];
    const curDate = dateList.length > 0 ? dateList[(nextAttempts - 1) % dateList.length] : 'Scanning';

    await chrome.storage.local.set({
      attempts: nextAttempts,
      cycle: nextCycle,
      stageLabel: \`Checking \${curDate} (#\${nextAttempts})\`,
    });
    updateHud(nextAttempts);
  }

  function startLoop() {
    if (!appEnabled || !isTopFrame || !isIvacSite) return;
    stopLoop();
    const intervalMs = Math.max(1500, Math.min(60000, (Number(activeProfile?.retryIntervalSec) || 2) * 1000));
    runCheckCycle();
    checkTimer = setInterval(runCheckCycle, intervalMs);
  }

  function stopLoop() {
    if (checkTimer) {
      clearInterval(checkTimer);
      checkTimer = null;
    }
  }

  function updateHud(attemptsCount) {
    if (!hudHost) return;
    hudHost.style.display = showFloatingHud ? 'block' : 'none';
    if (!hudRefs) return;
    hudRefs.dot.style.background = !appEnabled
      ? '#f43f5e'
      : currentState === 'running'
      ? '#10b981'
      : currentState === 'paused'
      ? '#f59e0b'
      : '#64748b';
    hudRefs.status.textContent = !appEnabled
      ? 'OFF'
      : currentState === 'running'
      ? (attemptsCount ? \`RUN #\${attemptsCount}\` : 'RUNNING')
      : currentState === 'paused'
      ? 'PAUSED'
      : currentState === 'stopped'
      ? 'STOPPED'
      : 'READY';
    hudRefs.profile.textContent = activeProfile?.label || 'Slot Master Pro';
  }

  function mountFloatingHud() {
    if (!isTopFrame || !isIvacSite) return;
    if (document.getElementById('slot-master-pro-hud')) {
      hudHost = document.getElementById('slot-master-pro-hud');
      updateHud();
      return;
    }
    hudHost = document.createElement('div');
    hudHost.id = 'slot-master-pro-hud';
    hudHost.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483647;';
    const shadow = hudHost.attachShadow({ mode: 'open' });
    shadow.innerHTML = \`
      <style>
        .box{font-family:system-ui,sans-serif;background:#0b1524;color:#f1f5f9;border:1px solid #1e3a5f;border-radius:14px;padding:10px 12px;box-shadow:0 12px 30px rgba(0,0,0,.45);min-width:250px;font-size:12px;}
        .top{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;}
        .title{display:flex;align-items:center;gap:6px;font-weight:700;font-size:12px;}
        .dot{width:8px;height:8px;border-radius:999px;background:#64748b;}
        .badge{font-size:10px;font-weight:700;padding:2px 7px;border-radius:999px;background:rgba(16,185,129,.18);color:#34d399;}
        .btns{display:flex;gap:5px;flex-wrap:wrap;}
        button{border:1px solid #334155;background:#111c2b;color:#e2e8f0;border-radius:999px;padding:5px 9px;font-size:11px;font-weight:700;cursor:pointer;}
        button:hover{border-color:#10b981;color:#fff;}
        .run{background:#059669;border-color:#34d399;color:#fff;}
        .stop{background:rgba(244,63,94,.16);border-color:#f43f5e;color:#fda4af;}
        .min{padding:2px 7px;font-size:11px;}
        .collapsed .btns{display:none;}
      </style>
      <div class="box" id="hudBox">
        <div class="top">
          <div class="title"><span class="dot" id="hudDot"></span><span id="hudProfile">Slot Master Pro</span></div>
          <div style="display:flex;align-items:center;gap:5px;">
            <span class="badge" id="hudStatus">READY</span>
            <button type="button" class="min" id="hudMin">−</button>
          </div>
        </div>
        <div class="btns">
          <button type="button" class="run" id="hudStart">Start</button>
          <button type="button" id="hudPause">Pause</button>
          <button type="button" class="stop" id="hudStop">Stop</button>
          <button type="button" id="hudFill">Fill Form</button>
          <button type="button" id="hudOtp">Fill OTP</button>
        </div>
      </div>
    \`;
    document.documentElement.appendChild(hudHost);

    const box = shadow.getElementById('hudBox');
    hudRefs = {
      dot: shadow.getElementById('hudDot'),
      profile: shadow.getElementById('hudProfile'),
      status: shadow.getElementById('hudStatus'),
    };

    let hudFlashTimer = null;
    function flashHud(text) {
      if (!hudRefs?.status) return;
      hudRefs.status.textContent = text;
      if (hudFlashTimer) clearTimeout(hudFlashTimer);
      hudFlashTimer = setTimeout(() => updateHud(), 2000);
    }

    shadow.getElementById('hudMin').addEventListener('click', () => box.classList.toggle('collapsed'));
    shadow.getElementById('hudStart').addEventListener('click', () => {
      chrome.runtime.sendMessage({ type: 'START_ASSISTANT', profile: activeProfile }, () => { void chrome.runtime.lastError; });
    });
    shadow.getElementById('hudPause').addEventListener('click', () => {
      chrome.runtime.sendMessage({ type: 'PAUSE_ASSISTANT' }, () => { void chrome.runtime.lastError; });
    });
    shadow.getElementById('hudStop').addEventListener('click', () => {
      chrome.runtime.sendMessage({ type: 'STOP_ASSISTANT' }, () => { void chrome.runtime.lastError; });
    });
    shadow.getElementById('hudFill').addEventListener('click', () => {
      const count = fillProfileFields(activeProfile);
      flashHud(count > 0 ? \`FILLED (\${count})\` : 'NO FIELDS');
    });
    shadow.getElementById('hudOtp').addEventListener('click', async () => {
      const s = await chrome.storage.local.get(['lastReceivedOtp']);
      if (s.lastReceivedOtp?.otpCode) {
        const ok = fillOtpInDocument(s.lastReceivedOtp.otpCode);
        flashHud(ok ? 'OTP OK' : 'NO OTP BOX');
      } else {
        flashHud('NO OTP');
      }
    });
    updateHud();
  }

  const observer = new MutationObserver(() => {
    if (pendingOtp && Date.now() < pendingOtpExpiresAt) {
      if (fillOtpInDocument(pendingOtp)) pendingOtp = null;
    }
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (!msg || !msg.type) return false;

    if (msg.type === 'EXT_FILL_OTP' && msg.otp) {
      pendingOtp = String(msg.otp).trim();
      pendingOtpExpiresAt = Date.now() + 60000;
      const filled = fillOtpInDocument(pendingOtp);
      if (filled) pendingOtp = null;
      sendResponse({ ok: true, filled });
      return false;
    }

    if (msg.type === 'EXT_FILL_PROFILE' && msg.profile) {
      activeProfile = msg.profile;
      const filledCount = fillProfileFields(msg.profile);
      updateHud();
      sendResponse({ ok: true, filledCount });
      return false;
    }

    if (msg.type === 'EXT_ATTACH_PDF' && msg.base64) {
      const res = attachPdfToFileInput(msg.slotIndex, msg.fileName, msg.base64);
      if (res.ok && hudRefs?.status) {
        hudRefs.status.textContent = 'PDF OK';
        setTimeout(() => updateHud(), 2000);
      }
      sendResponse(res);
      return false;
    }

    if (msg.type === 'EXT_PROFILE_UPDATED' && msg.profile) {
      activeProfile = msg.profile;
      updateHud();
      sendResponse({ ok: true });
      return false;
    }

    if (msg.type === 'EXT_SETTINGS_UPDATED') {
      autoFillOnLoad = Boolean(msg.autoFillOnLoad);
      showFloatingHud = msg.showFloatingHud !== false;
      updateHud();
      sendResponse({ ok: true });
      return false;
    }

    if (msg.type === 'EXT_STATE_CHANGED') {
      if (typeof msg.appEnabled === 'boolean') appEnabled = msg.appEnabled;
      currentState = msg.state || 'idle';
      if (msg.profile) activeProfile = msg.profile;
      if (appEnabled && currentState === 'running') startLoop();
      else stopLoop();
      updateHud();
      sendResponse({ ok: true });
      return false;
    }

    return false;
  });

  window.addEventListener('message', (event) => {
    if (event.source !== window || !event.data || event.data.source !== 'IVAC_PRO_EXT') return;
    const { action, payload } = event.data;
    if (action === 'FILL_OTP' && payload?.otp) {
      pendingOtp = String(payload.otp).trim();
      pendingOtpExpiresAt = Date.now() + 60000;
      if (fillOtpInDocument(pendingOtp)) pendingOtp = null;
    }
    if (action === 'RETRY_UPLOAD') {
      const fileInput = document.querySelector('input[type="file"][accept*="pdf" i], input[type="file"]');
      if (fileInput) fileInput.dispatchEvent(new Event('change', { bubbles: true }));
    }
  });

  chrome.storage.local.get(
    ['appEnabled', 'ivacState', 'activeProfile', 'showFloatingHud', 'autoFillOnLoad'],
    (store) => {
      appEnabled = store.appEnabled !== false;
      currentState = store.ivacState || 'idle';
      activeProfile = store.activeProfile || null;
      showFloatingHud = store.showFloatingHud !== false;
      autoFillOnLoad = Boolean(store.autoFillOnLoad);
      mountFloatingHud();
      if (appEnabled && autoFillOnLoad && activeProfile) {
        setTimeout(() => fillProfileFields(activeProfile), 900);
      }
      if (appEnabled && currentState === 'running') startLoop();
    }
  );
})();
`}function m(){return`# Slot Master Pro 3.26.0 (Chrome Extension — Manifest V3)

## Browser Installation
1. Unzip this archive to a permanent folder on your computer.
2. Open \`chrome://extensions\` (or \`edge://extensions\`, \`brave://extensions\`).
3. Turn ON **Developer mode**.
4. Click **Load unpacked** and select the extracted folder (containing \`manifest.json\`).
5. Pin **Slot Master Pro 3.26.0** to your toolbar and reload \`payment.ivacbd.com\`.
6. Tip: You can open the extension from the toolbar icon, Chrome Side Panel, or Extension Options (full tab).

## Developer Details
- **Name:** মোঃ মনিরুজ্জামান রাসেল
- **Email:** 017rasel@gmail.com
- **WhatsApp:** 01740610375 (০১৭৪০৬১০৩৭৫)
`}async function h(e,t){let n=new o.default,{relayOrigin:r}=u(t),i=r,a=`${i}/api/otp/push`,l=`${i}/api/otp/health`,d=await c(`/pwa-192x192.png`,!0);d&&(n.file(`app/src/main/res/mipmap-xxxhdpi/ic_launcher.png`,d),n.file(`app/src/main/res/mipmap-xxhdpi/ic_launcher.png`,d),n.file(`app/src/main/res/mipmap-xhdpi/ic_launcher.png`,d)),n.file(`README.md`,`# Slot Master OTP Bridge — Android App (Kotlin / Gradle)

Complete Android Studio project built to forward **IVAC** and **Mobile Banking (bKash / Nagad / Rocket / Upay)** OTP codes directly from your Android phone to **Slot Master Pro 3.26.0** (both the Web App and Chrome Extension).

## Pre-Configured Settings
- **Pairing Code:** \`${e}\`
- **Live Relay Endpoint:** \`${a}\`
- **Health Check:** \`${l}\`

## Build APK in Android Studio
1. Extract this ZIP archive.
2. Open **Android Studio** -> **Open** -> select this extracted folder.
3. Wait for Gradle Sync to finish (internet required once).
4. Click **Build -> Build Bundle(s) / APK(s) -> Build APK(s)**.
5. Install \`app/build/outputs/apk/debug/app-debug.apk\` on your Android phone.
6. Open **Slot Master OTP Bridge**, tap **Grant SMS Permission** and (optional) **Enable Notification Access**, then tap **Test Connection**.

## Features Included
- Instant background **SMS Receiver** (\`SmsOtpReceiver.kt\`)
- **Notification Listener Service** (\`OtpNotificationListener.kt\`) for RCS / banking app push OTPs
- Smart English & Bengali digit (\`০-৯\`) OTP parser (\`OtpParser.kt\`)
- **Test Connection** button + **1-tap Manual Send OTP** fallback inside the app
- Zero hardcoded payment PINs or passwords

## Developer Details
- **Name:** মোঃ মনিরুজ্জামান রাসেল
- **Email:** 017rasel@gmail.com
- **WhatsApp:** 01740610375 (০১৭৪০৬১০৩৭৫)
`),n.file(`settings.gradle.kts`,`pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}
rootProject.name = "SlotMasterOtpBridge"
include(":app")
`),n.file(`build.gradle.kts`,`plugins {
    id("com.android.application") version "8.5.2" apply false
    id("org.jetbrains.kotlin.android") version "1.9.24" apply false
}
`),n.file(`gradle.properties`,`org.gradle.jvmargs=-Xmx2048m -Dfile.encoding=UTF-8
android.useAndroidX=true
kotlin.code.style=official
android.nonTransitiveRClass=true
`),n.file(`app/build.gradle.kts`,`plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.slotmasterpro.otpbridge"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.slotmasterpro.otpbridge"
        minSdk = 24
        targetSdk = 35
        versionCode = 1
        versionName = "3.26.0"
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("com.google.android.material:material:1.12.0")
}
`),n.file(`app/proguard-rules.pro`,`# Slot Master OTP Bridge ProGuard Rules
`),n.file(`app/src/main/AndroidManifest.xml`,`<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">

    <uses-feature android:name="android.hardware.telephony" android:required="false" />

    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
    <uses-permission android:name="android.permission.RECEIVE_SMS" />
    <uses-permission android:name="android.permission.READ_SMS" />
    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />

    <application
        android:allowBackup="false"
        android:icon="@mipmap/ic_launcher"
        android:label="@string/app_name"
        android:supportsRtl="true"
        android:theme="@style/Theme.SlotMasterOtpBridge">

        <activity
            android:name=".MainActivity"
            android:exported="true"
            android:windowSoftInputMode="adjustResize">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>

        <!-- Instant SMS OTP Receiver -->
        <receiver
            android:name=".SmsOtpReceiver"
            android:enabled="true"
            android:exported="true"
            android:permission="android.permission.BROADCAST_SMS">
            <intent-filter android:priority="999">
                <action android:name="android.provider.Telephony.SMS_RECEIVED" />
            </intent-filter>
        </receiver>

        <!-- Optional Notification Listener for RCS / Banking App Push OTPs -->
        <service
            android:name=".OtpNotificationListener"
            android:exported="true"
            android:label="@string/app_name"
            android:permission="android.permission.BIND_NOTIFICATION_LISTENER_SERVICE">
            <intent-filter>
                <action android:name="android.service.notification.NotificationListenerService" />
            </intent-filter>
        </service>
    </application>
</manifest>
`),n.file(`app/src/main/java/com/slotmasterpro/otpbridge/OtpParser.kt`,`package com.slotmasterpro.otpbridge

object OtpParser {
    private val OTP_REGEX = Regex("""\\b(\\d{4,8})\\b""")

    data class ParsedOtp(
        val code: String,
        val kind: String,
        val sender: String,
        val preview: String
    )

    fun toEnglishDigits(input: String): String {
        val bn = "০১২৩৪৫৬৭৮৯"
        val sb = StringBuilder(input.length)
        for (ch in input) {
            val idx = bn.indexOf(ch)
            sb.append(if (idx >= 0) ('0' + idx) else ch)
        }
        return sb.toString()
    }

    fun parse(sender: String, rawMessage: String, allowAnyDigit: Boolean = false): ParsedOtp? {
        val normalizedMsg = toEnglishDigits(rawMessage)
        val lower = (sender + " " + rawMessage).lowercase()

        val isPayment =
            lower.contains("bkash") || lower.contains("nagad") ||
            lower.contains("rocket") || lower.contains("upay") ||
            lower.contains("payment") || lower.contains("card") ||
            lower.contains("বিকাশ") || lower.contains("নগদ") || lower.contains("রকেট")

        val isRelevant =
            allowAnyDigit || isPayment ||
            lower.contains("ivac") || lower.contains("visa") ||
            lower.contains("otp") || lower.contains("verification") ||
            lower.contains("code") || lower.contains("ওটিপি")

        if (!isRelevant) return null

        val match = OTP_REGEX.find(normalizedMsg) ?: return null
        return ParsedOtp(
            code = match.groupValues[1],
            kind = if (isPayment) "payment" else "login",
            sender = sender.ifBlank { if (isPayment) "MobileBanking" else "IVAC-BD" },
            preview = rawMessage.take(160)
        )
    }
}
`),n.file(`app/src/main/java/com/slotmasterpro/otpbridge/OtpForwarder.kt`,`package com.slotmasterpro.otpbridge

import android.content.Context
import android.content.Intent
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.net.HttpURLConnection
import java.net.URL
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.concurrent.thread

object OtpForwarder {
    const val PREFS_NAME = "slot_master_otp_bridge"
    const val DEFAULT_PAIRING_CODE = "${e}"
    const val DEFAULT_ENDPOINT = "${a}"
    const val ACTION_LOG = "com.slotmasterpro.otpbridge.LOG_EVENT"

    fun getPairingCode(context: Context): String =
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .getString("pairing_code", DEFAULT_PAIRING_CODE) ?: DEFAULT_PAIRING_CODE

    fun getEndpoint(context: Context): String =
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .getString("endpoint_url", DEFAULT_ENDPOINT) ?: DEFAULT_ENDPOINT

    fun isEnabled(context: Context): Boolean =
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .getBoolean("bridge_enabled", true)

    fun saveLog(context: Context, line: String) {
        val ts = SimpleDateFormat("HH:mm:ss", Locale.US).format(Date())
        val entry = "[$ts] $line"
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val existing = prefs.getString("recent_logs", "") ?: ""
        val merged = (entry + "\\n" + existing).lines().take(25).joinToString("\\n")
        prefs.edit().putString("recent_logs", merged).apply()

        val intent = Intent(ACTION_LOG).apply {
            setPackage(context.packageName)
            putExtra("entry", entry)
        }
        context.sendBroadcast(intent)
    }

    fun testConnection(context: Context, onResult: (Boolean, String) -> Unit) {
        val pushUrl = getEndpoint(context).trim()
        val healthUrl = pushUrl.replace("/api/otp/push", "/api/otp/health")
        if (!healthUrl.startsWith("https://")) {
            onResult(false, "Endpoint must start with https://")
            return
        }
        thread {
            try {
                val conn = (URL(healthUrl).openConnection() as HttpURLConnection).apply {
                    requestMethod = "GET"
                    connectTimeout = 8000
                    readTimeout = 8000
                }
                val code = conn.responseCode
                conn.disconnect()
                if (code in 200..299) {
                    saveLog(context, "Connected to Slot Master relay ($code)")
                    onResult(true, "Connected successfully (HTTP $code)")
                } else {
                    onResult(false, "Server returned HTTP $code")
                }
            } catch (e: Exception) {
                onResult(false, "Connection error: \${e.localizedMessage ?: "unreachable"}")
            }
        }
    }

    fun forwardAsync(
        context: Context,
        parsed: OtpParser.ParsedOtp,
        onResult: ((Boolean, String) -> Unit)? = null
    ) {
        if (!isEnabled(context)) {
            onResult?.invoke(false, "Bridge forwarding is paused.")
            return
        }
        val endpoint = getEndpoint(context).trim()
        val pairing = getPairingCode(context).trim()
        if (endpoint.isBlank() || !endpoint.startsWith("https://")) {
            saveLog(context, "Invalid HTTPS endpoint")
            onResult?.invoke(false, "Endpoint must start with https://")
            return
        }

        thread {
            try {
                val json = JSONObject().apply {
                    put("pairingCode", pairing)
                    put("sender", parsed.sender)
                    put("otp", parsed.code)
                    put("kind", parsed.kind)
                    put("message", parsed.preview)
                }

                val conn = (URL(endpoint).openConnection() as HttpURLConnection).apply {
                    requestMethod = "POST"
                    connectTimeout = 8000
                    readTimeout = 8000
                    doOutput = true
                    setRequestProperty("Content-Type", "application/json; charset=UTF-8")
                    setRequestProperty("X-Pairing-Code", pairing)
                }
                conn.outputStream.use { it.write(json.toString().toByteArray(Charsets.UTF_8)) }

                val code = conn.responseCode
                val stream = if (code in 200..299) conn.inputStream else conn.errorStream
                val respText = stream?.let {
                    BufferedReader(InputStreamReader(it)).use { r -> r.readText() }
                }.orEmpty()
                conn.disconnect()

                if (code in 200..299) {
                    saveLog(context, "Sent \${parsed.kind.uppercase()} OTP \${parsed.code} (\${parsed.sender})")
                    onResult?.invoke(true, "Sent OTP \${parsed.code}!")
                } else {
                    saveLog(context, "Failed HTTP $code: \${respText.take(60)}")
                    onResult?.invoke(false, "HTTP $code")
                }
            } catch (e: Exception) {
                saveLog(context, "Error: \${e.localizedMessage ?: "network error"}")
                onResult?.invoke(false, e.localizedMessage ?: "Network error")
            }
        }
    }
}
`),n.file(`app/src/main/java/com/slotmasterpro/otpbridge/SmsOtpReceiver.kt`,`package com.slotmasterpro.otpbridge

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.provider.Telephony

class SmsOtpReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Telephony.Sms.Intents.SMS_RECEIVED_ACTION) return
        val messages = Telephony.Sms.Intents.getMessagesFromIntent(intent)
        if (messages.isEmpty()) return

        val sender = messages.first().originatingAddress.orEmpty()
        val combinedBody = messages.joinToString(separator = "") { it.messageBody.orEmpty() }
        val parsed = OtpParser.parse(sender, combinedBody) ?: return
        OtpForwarder.forwardAsync(context, parsed)
    }
}
`),n.file(`app/src/main/java/com/slotmasterpro/otpbridge/OtpNotificationListener.kt`,`package com.slotmasterpro.otpbridge

import android.app.Notification
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification

class OtpNotificationListener : NotificationListenerService() {
    private var lastHash = 0
    private var lastSentAt = 0L

    override fun onNotificationPosted(sbn: StatusBarNotification) {
        val pkg = sbn.packageName.orEmpty().lowercase()
        // Ignore our own notifications
        if (pkg == packageName) return

        val extras = sbn.notification.extras
        val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString().orEmpty()
        val text = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString().orEmpty()
        val bigText = extras.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString().orEmpty()
        val content = if (bigText.length > text.length) bigText else text
        if (content.isBlank()) return

        val parsed = OtpParser.parse(title.ifBlank { pkg }, content) ?: return
        val hash = (parsed.code + parsed.kind).hashCode()
        val now = System.currentTimeMillis()
        if (hash == lastHash && now - lastSentAt < 15_000) return

        lastHash = hash
        lastSentAt = now
        OtpForwarder.forwardAsync(this, parsed)
    }
}
`),n.file(`app/src/main/java/com/slotmasterpro/otpbridge/MainActivity.kt`,`package com.slotmasterpro.otpbridge

import android.Manifest
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.widget.Button
import android.widget.EditText
import android.widget.Switch
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat

class MainActivity : AppCompatActivity() {
    private lateinit var logText: TextView

    private val logReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            refreshLogs()
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        val prefs = getSharedPreferences(OtpForwarder.PREFS_NAME, MODE_PRIVATE)
        val enabledSwitch = findViewById<Switch>(R.id.enabledSwitch)
        val pairingInput = findViewById<EditText>(R.id.pairingInput)
        val endpointInput = findViewById<EditText>(R.id.endpointInput)
        val statusText = findViewById<TextView>(R.id.statusText)
        val saveBtn = findViewById<Button>(R.id.saveBtn)
        val testBtn = findViewById<Button>(R.id.testBtn)
        val smsPermBtn = findViewById<Button>(R.id.smsPermBtn)
        val notifPermBtn = findViewById<Button>(R.id.notifPermBtn)
        val manualOtpInput = findViewById<EditText>(R.id.manualOtpInput)
        val sendManualBtn = findViewById<Button>(R.id.sendManualBtn)
        logText = findViewById(R.id.logText)

        enabledSwitch.isChecked = prefs.getBoolean("bridge_enabled", true)
        pairingInput.setText(prefs.getString("pairing_code", OtpForwarder.DEFAULT_PAIRING_CODE))
        endpointInput.setText(prefs.getString("endpoint_url", OtpForwarder.DEFAULT_ENDPOINT))
        refreshLogs()

        enabledSwitch.setOnCheckedChangeListener { _, checked ->
            prefs.edit().putBoolean("bridge_enabled", checked).apply()
            statusText.text = if (checked) "Auto-forward ON" else "Auto-forward PAUSED"
        }

        saveBtn.setOnClickListener {
            val code = pairingInput.text.toString().trim().uppercase()
            val url = endpointInput.text.toString().trim()
            prefs.edit()
                .putString("pairing_code", code)
                .putString("endpoint_url", url)
                .apply()
            statusText.text = "Saved pairing $code"
            OtpForwarder.saveLog(this, "Saved pairing code $code")
        }

        testBtn.setOnClickListener {
            statusText.text = "Testing relay connection..."
            OtpForwarder.testConnection(this) { ok, msg ->
                runOnUiThread {
                    statusText.text = if (ok) "OK: $msg" else "ERR: $msg"
                }
            }
        }

        smsPermBtn.setOnClickListener {
            val needed = mutableListOf(Manifest.permission.RECEIVE_SMS, Manifest.permission.READ_SMS)
            if (Build.VERSION.SDK_INT >= 33) {
                needed.add(Manifest.permission.POST_NOTIFICATIONS)
            }
            ActivityCompat.requestPermissions(this, needed.toTypedArray(), 101)
        }

        notifPermBtn.setOnClickListener {
            startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
        }

        sendManualBtn.setOnClickListener {
            val raw = manualOtpInput.text.toString().trim()
            val parsed = OtpParser.parse("Android-Manual", raw, allowAnyDigit = true)
            if (parsed == null) {
                statusText.text = "Enter a valid 4–8 digit OTP or SMS text."
                return@setOnClickListener
            }
            statusText.text = "Sending OTP \${parsed.code}..."
            OtpForwarder.forwardAsync(this, parsed) { ok, msg ->
                runOnUiThread {
                    statusText.text = msg
                    if (ok) manualOtpInput.setText("")
                }
            }
        }

        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECEIVE_SMS) != PackageManager.PERMISSION_GRANTED) {
            statusText.text = "Tap 'Grant SMS Permission' to enable auto-forwarding."
        }
    }

    override fun onStart() {
        super.onStart()
        val filter = IntentFilter(OtpForwarder.ACTION_LOG)
        if (Build.VERSION.SDK_INT >= 33) {
            registerReceiver(logReceiver, filter, RECEIVER_NOT_EXPORTED)
        } else {
            registerReceiver(logReceiver, filter)
        }
        refreshLogs()
    }

    override fun onStop() {
        super.onStop()
        try { unregisterReceiver(logReceiver) } catch (_: Exception) {}
    }

    private fun refreshLogs() {
        val prefs = getSharedPreferences(OtpForwarder.PREFS_NAME, MODE_PRIVATE)
        val logs = prefs.getString("recent_logs", "") ?: ""
        logText.text = logs.ifBlank { "Waiting for incoming IVAC or mobile banking OTP..." }
    }
}
`),n.file(`app/src/main/res/values/strings.xml`,`<?xml version="1.0" encoding="utf-8"?>
<resources>
    <string name="app_name">Slot Master OTP Bridge</string>
</resources>
`),n.file(`app/src/main/res/values/colors.xml`,`<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="bg_dark">#070E17</color>
    <color name="surface_dark">#0D1624</color>
    <color name="emerald">#10B981</color>
    <color name="cyan">#06B6D4</color>
    <color name="text_primary">#F1F5F9</color>
    <color name="text_muted">#94A3B8</color>
</resources>
`),n.file(`app/src/main/res/values/themes.xml`,`<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="Theme.SlotMasterOtpBridge" parent="Theme.Material3.Dark.NoActionBar">
        <item name="colorPrimary">@color/emerald</item>
        <item name="android:windowBackground">@color/bg_dark</item>
        <item name="android:statusBarColor">@color/bg_dark</item>
    </style>
</resources>
`),n.file(`app/src/main/res/layout/activity_main.xml`,`<?xml version="1.0" encoding="utf-8"?>
<ScrollView xmlns:android="http://schemas.android.com/apk/res/android"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:background="@color/bg_dark">

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:orientation="vertical"
        android:padding="20dp">

        <TextView
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:text="Slot Master OTP Bridge"
            android:textColor="@color/text_primary"
            android:textSize="22sp"
            android:textStyle="bold" />

        <TextView
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:layout_marginTop="4dp"
            android:text="v3.26.0 · Auto SMS &amp; Payment OTP Forwarder"
            android:textColor="@color/emerald"
            android:textSize="12sp" />

        <Switch
            android:id="@+id/enabledSwitch"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:layout_marginTop="18dp"
            android:checked="true"
            android:text="Auto-Forward Incoming OTPs"
            android:textColor="@color/text_primary" />

        <TextView
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:layout_marginTop="16dp"
            android:text="Pairing Code (from Slot Master Pro)"
            android:textColor="@color/text_muted"
            android:textSize="12sp" />

        <EditText
            android:id="@+id/pairingInput"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:layout_marginTop="6dp"
            android:background="@color/surface_dark"
            android:hint="ABC-123"
            android:padding="12dp"
            android:textColor="@color/emerald"
            android:textSize="20sp"
            android:textStyle="bold" />

        <TextView
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:layout_marginTop="14dp"
            android:text="Relay Endpoint URL"
            android:textColor="@color/text_muted"
            android:textSize="12sp" />

        <EditText
            android:id="@+id/endpointInput"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:layout_marginTop="6dp"
            android:background="@color/surface_dark"
            android:hint="https://.../api/otp/push"
            android:padding="12dp"
            android:textColor="@color/text_primary"
            android:textSize="13sp" />

        <LinearLayout
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:layout_marginTop="14dp"
            android:orientation="horizontal">

            <Button
                android:id="@+id/saveBtn"
                android:layout_width="0dp"
                android:layout_height="wrap_content"
                android:layout_marginEnd="6dp"
                android:layout_weight="1"
                android:text="Save Pairing" />

            <Button
                android:id="@+id/testBtn"
                android:layout_width="0dp"
                android:layout_height="wrap_content"
                android:layout_marginStart="6dp"
                android:layout_weight="1"
                android:text="Test Link" />
        </LinearLayout>

        <LinearLayout
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:layout_marginTop="8dp"
            android:orientation="horizontal">

            <Button
                android:id="@+id/smsPermBtn"
                android:layout_width="0dp"
                android:layout_height="wrap_content"
                android:layout_marginEnd="6dp"
                android:layout_weight="1"
                android:text="Grant SMS" />

            <Button
                android:id="@+id/notifPermBtn"
                android:layout_width="0dp"
                android:layout_height="wrap_content"
                android:layout_marginStart="6dp"
                android:layout_weight="1"
                android:text="Notif Access" />
        </LinearLayout>

        <TextView
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:layout_marginTop="20dp"
            android:text="Manual Send OTP"
            android:textColor="@color/text_muted"
            android:textSize="12sp" />

        <EditText
            android:id="@+id/manualOtpInput"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:layout_marginTop="6dp"
            android:background="@color/surface_dark"
            android:hint="Type OTP or paste SMS"
            android:padding="12dp"
            android:textColor="@color/text_primary" />

        <Button
            android:id="@+id/sendManualBtn"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:layout_marginTop="8dp"
            android:text="Send OTP Now" />

        <TextView
            android:id="@+id/statusText"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:layout_marginTop="14dp"
            android:text="Ready for OTP auto-forwarding"
            android:textColor="@color/emerald"
            android:textSize="13sp"
            android:textStyle="bold" />

        <TextView
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:layout_marginTop="18dp"
            android:text="Recent Activity"
            android:textColor="@color/text_muted"
            android:textSize="12sp" />

        <TextView
            android:id="@+id/logText"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:layout_marginTop="6dp"
            android:background="@color/surface_dark"
            android:fontFamily="monospace"
            android:padding="12dp"
            android:text="Waiting for incoming OTP..."
            android:textColor="@color/text_muted"
            android:textSize="11sp" />

        <TextView
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:layout_marginTop="20dp"
            android:gravity="center"
            android:text="Dev: মোঃ মনিরুজ্জামান রাসেল · 017rasel@gmail.com · WhatsApp: 01740610375"
            android:textColor="@color/text_muted"
            android:textSize="11sp" />
    </LinearLayout>
</ScrollView>
`),s(await n.generateAsync({type:`blob`}),`Slot-Master-OTP-Bridge-Android-App.zip`)}export{h as exportAndroidKotlinZip,d as exportChromeExtensionZip};
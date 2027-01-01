import assert from 'node:assert/strict';
import {decode} from '../decoder.mjs';

// Generate synthetic, checksum-valid UPC-A/EAN bar patterns to exercise the
// bundled decoder directly, without a phone camera or third-party service.
const L=['0001101','0011001','0010011','0111101','0100011','0110001','0101111','0111011','0110111','0001011'];
const invert=s=>s.replace(/[01]/g,x=>x==='0'?'1':'0');
const R=L.map(invert),G=R.map(s=>[...s].reverse().join(''));
const parity=['LLLLLL','LLGLGG','LLGGLG','LLGGGL','LGLLGG','LGGLLG','LGGGLL','LGLGLG','LGLGGL','LGGLGL'];
function modules(code){
 if(code.length===12)code='0'+code;
 if(code.length===8)return '101'+[...code.slice(0,4)].map(d=>L[d]).join('')+'01010'+[...code.slice(4)].map(d=>R[d]).join('')+'101';
 if(code.length!==13)throw Error('Unsupported test format');
 return '101'+[...code.slice(1,7)].map((d,i)=>(parity[code[0]][i]==='L'?L:G)[d]).join('')+'01010'+[...code.slice(7)].map(d=>R[d]).join('')+'101';
}
function frame(code,{scale=3,dark=0,light=255,reverse=false}={}){
 let bits='0'.repeat(12)+modules(code)+'0'.repeat(12);
 if(reverse)bits=[...bits].reverse().join('');
 const width=bits.length*scale,height=96,data=new Uint8ClampedArray(width*height*4);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const value=bits[Math.floor(x/scale)]==='1'&&y>=8&&y<height-8?dark:light;
  const i=(y*width+x)*4;data[i]=data[i+1]=data[i+2]=value;data[i+3]=255;
 }
 return {data,width,height};
}
for(const code of ['041364162829','4006381333931','96385074']){
 assert.equal(decode(frame(code)),code);
 assert.equal(decode(frame(code,{scale:4,dark:45,light:205})),code);
 assert.equal(decode(frame(code,{reverse:true})),code);
}
assert.throws(()=>decode(frame('041364162828'))); // invalid check digit
assert.throws(()=>decode({data:new Uint8ClampedArray(320*96*4).fill(255),width:320,height:96}));
console.log('Barcode decoder tests passed: UPC-A, EAN-13, EAN-8, reverse orientation, contrast and invalid checksum.');

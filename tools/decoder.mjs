// Bundle with esbuild as documented in README. Frames stay on device.
import Reader from '@zxing/library/es2015/core/oned/MultiFormatUPCEANReader'
import UPCE from '@zxing/library/es2015/core/oned/UPCEReader'
import Format from '@zxing/library/es2015/core/BarcodeFormat'
import Bitmap from '@zxing/library/es2015/core/BinaryBitmap'
import Source from '@zxing/library/es2015/core/RGBLuminanceSource'
import Hybrid from '@zxing/library/es2015/core/common/HybridBinarizer'

const reader=new Reader()
export function decode({data,width,height}){
 const gray=new Uint8ClampedArray(width*height)
 for(let i=0,j=0;i<gray.length;i++,j+=4)gray[i]=(data[j]+2*data[j+1]+data[j+2])>>2
 const result=reader.decode(new Bitmap(new Hybrid(new Source(gray,width,height))))
 return result.getBarcodeFormat()===Format.UPC_E?UPCE.convertUPCEtoUPCA(result.getText()):result.getText()
}

// Gửi ảnh qua API backend để nhận diện nguyên liệu.
import {Platform} from 'react-native';
import {File} from 'expo-file-system';
import {fetch} from 'expo/fetch';
import {getApiBaseUrl} from './api';
import {getAuthUser} from './auth';
export type Detection={name:string;count:number;confidence:number|null;image?:string;suggested?:boolean};
export function normalizeDetections(value:unknown):Detection[]{
 if(!Array.isArray(value))return [];
 return value.filter((item):item is Record<string,unknown>=>!!item&&typeof item==='object'&&typeof item.name==='string'&&!!item.name.trim()).map(item=>({name:(item.name as string).trim(),count:typeof item.count==='number'&&Number.isInteger(item.count)&&item.count>0?item.count:1,confidence:typeof item.confidence==='number'&&Number.isFinite(item.confidence)&&item.confidence>=0&&item.confidence<=1?item.confidence:null,...(item.suggested===true?{suggested:true}:{}),...(typeof item.image==='string'&&item.image.startsWith('data:image/jpeg;base64,')?{image:item.image}:{})}));
}
export async function analyzePhoto(uri:string,signal:AbortSignal){
 const data=new FormData();
 if(Platform.OS==='web'){const response=await fetch(uri,{signal});const blob=await response.blob();data.append('file',blob,'scan-image');}
 else{const file=new File(uri);data.append('file',file,file.name);}
 const user=await getAuthUser();
 const token=user?.token || user?.sessionToken;
 const response=await fetch(`${getApiBaseUrl()}/api/scan/predict`,{method:'POST',body:data,signal,headers:token?{Authorization:`Bearer ${token}`}:{}});
 const result=await response.json().catch(()=>null);
 if(!response.ok||!result?.success||!Array.isArray(result.detections))throw new Error(typeof result?.detail==='string'?result.detail:result?.message||'Model chưa trả về kết quả hợp lệ.');
 return normalizeDetections(result.detections);
}

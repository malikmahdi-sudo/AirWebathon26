import { ImageClassifier } from '@mediapipe/tasks-vision'
import wasmLoaderPath from '@mediapipe/tasks-vision/vision_wasm_internal.js?url'
import wasmBinaryPath from '@mediapipe/tasks-vision/vision_wasm_internal.wasm?url'

const subjects = [
  [/toilet|washbasin|sink|faucet|plunger|shower|bathtub|water tower|cistern/i,'plumbing'],
  [/garbage|trash|wastebin|dustbin|ashcan|recycling/i,'waste collection'],
  [/street lamp|streetlight|lampshade|spotlight|switch|power plug|light bulb|traffic light/i,'electrical equipment'],
  [/manhole|picket fence|park bench|street sign|guardrail|railing|turnstile|sliding door/i,'roads or building facilities']
]
let model
export async function recognizePhoto(url) {
  model ??= ImageClassifier.createFromOptions({wasmLoaderPath,wasmBinaryPath},{
    baseOptions:{modelAssetPath:'/efficientnet_lite0.tflite'},runningMode:'IMAGE',maxResults:3
  }).catch(error=>{model=null;throw error})
  const image=new Image()
  image.src=url
  await image.decode()
  const result=(await model).classify(image)
  for(const candidate of result.classifications[0]?.categories || []) {
    const label=candidate.displayName || candidate.categoryName
    const match=subjects.find(([pattern])=>pattern.test(label))
    if(candidate.score>=0.2 && match) return {label:label.split(',')[0],service:match[1]}
  }
  return null
}

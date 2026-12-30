$ErrorActionPreference='Stop'
Set-Location -LiteralPath $PSScriptRoot
foreach ($id in 'all-MiniLM-L6-v2','clip-vit-base-patch32') {
 $rev=if ($id -eq 'all-MiniLM-L6-v2') {'751bff37182d3f1213fa05d7196b954e230abad9'} else {'6b7c523703ae26e39be4b03774966f8571c7f523'}
 $dir=Join-Path $PSScriptRoot "public\models\$id"
 New-Item -ItemType Directory -Path "$dir\onnx" -Force|Out-Null
 $info=Invoke-RestMethod "https://huggingface.co/api/models/Xenova/$id/revision/$($rev)?blobs=true"
 foreach($f in $info.siblings){
  $name=$f.rfilename
  if($name -notmatch '^(config.json|tokenizer.json|tokenizer_config.json|preprocessor_config.json|special_tokens_map.json|onnx/(vision_model|text_model|model)_quantized.onnx)$'){continue}
  if($id -eq 'clip-vit-base-patch32' -and $name -eq 'onnx/model_quantized.onnx'){continue}
  $target=Join-Path $dir $name
  if(!(Test-Path -LiteralPath $target) -or (Get-Item $target).Length -ne $f.size){
    curl.exe -fsSL --retry 2 --max-time 240 "https://huggingface.co/Xenova/$id/resolve/$rev/$name" -o $target
    if($LASTEXITCODE -ne 0){throw $name}
  }
  if((Get-Item $target).Length -ne $f.size){throw "Wrong size $name"}
  if($f.lfs.sha256 -and (Get-FileHash $target).Hash -ne $f.lfs.sha256){throw "Checksum failed $name"}
  "$id/$name $($f.size)"
 }
}

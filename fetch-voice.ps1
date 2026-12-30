$ErrorActionPreference='Stop'
Set-Location -LiteralPath $PSScriptRoot
$rev="5332fcc35e32a33b86612b9a57a89be7906102b1"
$dir=Join-Path $PSScriptRoot "public\models\whisper-tiny"
New-Item -ItemType Directory -Force -Path "$dir\onnx"|Out-Null
$model=Invoke-RestMethod "https://huggingface.co/api/models/Xenova/whisper-tiny/revision/$($rev)?blobs=true"
foreach($f in $model.siblings){
 $name=$f.rfilename
 if($name -notmatch '^(config.json|generation_config.json|tokenizer.json|tokenizer_config.json|preprocessor_config.json|special_tokens_map.json|onnx/(decoder_model_merged|encoder_model)_quantized.onnx)$'){continue}
 $file=Join-Path $dir $name
 if(!(Test-Path -LiteralPath $file) -or (Get-Item $file).Length -ne $f.size){
  curl.exe -fsSL --retry 2 --max-time 240 "https://huggingface.co/Xenova/whisper-tiny/resolve/$rev/$name" -o $file
  if($LASTEXITCODE -ne 0){throw "Download failure $name"}
 }
 if((Get-Item $file).Length -ne $f.size){throw "Incomplete voice model $name"}
 if($f.lfs.sha256 -and (Get-FileHash -LiteralPath $file).Hash -ne $f.lfs.sha256){throw "Wrong checksum $name"}
 "$name ready"
}

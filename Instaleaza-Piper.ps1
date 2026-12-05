$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot

if (!(Test-Path -LiteralPath '.runtime/piper-env/Scripts/python.exe')) {
    python -m venv .runtime/piper-env
    if ($LASTEXITCODE) { throw 'Nu s-a putut crea mediul Python Piper.' }
}
& '.\.runtime\piper-env\Scripts\python.exe' -m pip install -r requirements-piper.txt
if ($LASTEXITCODE) { throw 'Instalarea dependintelor Piper a esuat.' }

New-Item -ItemType Directory -Force '.runtime/voices' | Out-Null
$voiceBase = 'https://huggingface.co/rhasspy/piper-voices/resolve/main/ro/ro_RO/mihai/medium'
$modelPath = '.runtime/voices/ro_RO-mihai-medium.onnx'
$expectedHash = 'AC9E1BE65C059279C53500F11E8C276657C7E48A2D33B733ADD35DBE75748E29'

if (!(Test-Path -LiteralPath $modelPath) -or (Get-FileHash -LiteralPath $modelPath -Algorithm SHA256).Hash -ne $expectedHash) {
    curl.exe -fLsS --max-time 180 "$voiceBase/ro_RO-mihai-medium.onnx" -o "$modelPath.download"
    if ($LASTEXITCODE) { throw 'Descarcarea modelului Mihai a esuat.' }
    if ((Get-FileHash -LiteralPath "$modelPath.download" -Algorithm SHA256).Hash -ne $expectedHash) {
        throw 'Modelul descarcat difera de versiunea verificata. Verifica sursa modelului.'
    }
    Move-Item -LiteralPath "$modelPath.download" -Destination $modelPath -Force
}
curl.exe -fLsS --max-time 30 "$voiceBase/ro_RO-mihai-medium.onnx.json" -o "$modelPath.json.download"
if ($LASTEXITCODE) { throw 'Descarcarea configuratiei Mihai a esuat.' }
if ((Get-FileHash -LiteralPath "$modelPath.json.download" -Algorithm SHA256).Hash -ne '676076B40563FD494FCA394265B0A90F9A984F2949B89ED3C83447917B3E8F3A') {
    throw 'Configuratia descarcata difera de versiunea verificata.'
}
Move-Item -LiteralPath "$modelPath.json.download" -Destination "$modelPath.json" -Force
curl.exe -fLsS --max-time 30 "$voiceBase/MODEL_CARD" -o '.runtime/voices/MIHAI_MODEL_CARD.txt'
if ($LASTEXITCODE) { throw 'Descarcarea informatiilor modelului a esuat.' }

& '.\.runtime\piper-env\Scripts\python.exe' -X utf8 -c "from piper_tts import PiperVoice; v=PiperVoice.load('.runtime/voices/ro_RO-mihai-medium.onnx', include_alignments=True); c=next(v.synthesize('Buna ziua.', include_alignments=True)); assert c.phoneme_alignments; print('Piper Mihai este pregatit.')"
if ($LASTEXITCODE) { throw 'Verificarea sintezei Piper a esuat.' }

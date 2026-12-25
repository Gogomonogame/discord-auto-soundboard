**Можна використати для вирівнювання звуку аудіо:**

```bash
Get-ChildItem sounds\*.mp3 | ForEach-Object {
  ffmpeg -y -i $_.FullName -af "loudnorm=I=-6:TP=-1.5:LRA=11" "sounds_norm\$($_.Name)"
}
```
```bash
Get-ChildItem sounds\*.ogg | ForEach-Object {
  ffmpeg -y -i $_.FullName -af "loudnorm=I=-6:TP=-1.5:LRA=11" "sounds_norm\$($_.Name)"
}
```
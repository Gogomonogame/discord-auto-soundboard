**Поради по triggers:**
* Точні слова / маркери: краще уникати надто коротких тригерів на кшталт «так» або «ну» — вони спрацьовуватимуть на кожній секунді розмови.
* Анти-тригери (опціонально): якщо є фрази-винятки (наприклад, контекст цитати), тримай їх окремим масивом.
* Кулдауни: глобальний (щоб бот не перетворював войс на кашу) і per-user (щоб один гравець не фармив звуки).

**Перевірка на наявність тригеру до наявності файлу:**
```bash
$cfg = Get-Content config\triggers.json -Raw -Encoding UTF8 | ConvertFrom-Json
$cfg.triggers.PSObject.Properties | ForEach-Object {
  $path = Join-Path "sounds" $_.Value
  [PSCustomObject]@{ Trigger = $_.Name; File = $_.Value; Exists = (Test-Path $path) }
}
```
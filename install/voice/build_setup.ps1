# build_setup.ps1 — собирает однофайловое приложение dist\ZESP-Voice-Setup.exe.
# Запуск: .\build_setup.ps1            (поставит PyInstaller, если его нет)
#         .\build_setup.ps1 -NoInstall (pyinstaller уже установлен)
param(
    [string]$Python = "python",
    [switch]$NoInstall
)
$ErrorActionPreference = "Stop"
$here = $PSScriptRoot
Push-Location $here

# Внешние программы (pip, PyInstaller) пишут INFO/warning в stderr. При
# ErrorActionPreference=Stop PowerShell считает это исключением, поэтому на
# время вызова гасим Stop и проверяем код возврата сами.
function Invoke-External($exe, $arguments) {
    $ErrorActionPreference = "Continue"
    & $exe @arguments 2>&1 | ForEach-Object { Write-Host $_ }
    $code = $LASTEXITCODE
    $ErrorActionPreference = "Stop"
    return $code
}

try {
    $version = & $Python -c "import sys; print('%d.%d' % sys.version_info[:2])" 2>$null
    if (-not $version -or [version]$version -lt [version]"3.10") {
        throw "Нужен Python 3.10+ (найден $version)"
    }
    if (-not $NoInstall) {
        Write-Host "Ставлю PyInstaller и pystray…"
        if ((Invoke-External $Python @("-m", "pip", "install", "--upgrade", "pyinstaller", "--quiet")) -ne 0) {
            throw "pip install pyinstaller завершился с ошибкой"
        }
        if ((Invoke-External $Python @("-m", "pip", "install", "--upgrade", "pystray", "Pillow", "--quiet")) -ne 0) {
            throw "pip install pystray завершился с ошибкой"
        }
    }
    $hasTray = & $Python -c "import pystray" 2>$null
    if ($LASTEXITCODE -ne 0) {
        throw "Нет модуля pystray: выполните .\build_setup.ps1 без -NoInstall"
    }

    # Внутрь exe кладём всё, что нужно установщику: рецепты, серверы, install.ps1.
    # Пути-источники абсолютные: spec-файл лежит в build\, относительные не найдутся.
    $data = @(
        ((Join-Path $here "packages") + ";packages"),
        ((Join-Path $here "install.ps1") + ";."),
        ((Join-Path $here "services.json") + ";."),
        ((Join-Path $here "opus.dll") + ";.")
    )
    Get-ChildItem $here -Filter *.py |
        Where-Object { $_.Name -ne "setup_gui.py" } |
        ForEach-Object { $data += ((Join-Path $here $_.Name) + ";.") }
    # Пакеты-подкаталоги (например, gigaedge_tts с __init__.py) — рекурсивно,
    # иначе install.ps1 нечего будет копировать в каталог установки.
    Get-ChildItem $here -Directory |
        Where-Object { Test-Path (Join-Path $_.FullName "__init__.py") } |
        ForEach-Object { $data += ((Join-Path $here $_.Name) + ";" + $_.Name) }

    $params = @(
        "--noconfirm", "--clean", "--onefile", "--windowed",
        "--name", "ZESP-Voice-Setup",
        "--distpath", (Join-Path $here "dist"),
        "--workpath", (Join-Path $here "build"),
        "--specpath", (Join-Path $here "build"),
        "--hidden-import", "pystray._win32",
        "--hidden-import", "PIL._tkinter_finder",
        # Pillow подтягивает numpy необязательным импортом — для иконки трея он не нужен.
        "--exclude-module", "numpy"
    )
    foreach ($item in $data) { $params += @("--add-data", $item) }
    $params += (Join-Path $here "setup_gui.py")

    Write-Host "Собираю приложение…"
    if ((Invoke-External $Python (@("-m", "PyInstaller") + $params)) -ne 0) {
        throw "PyInstaller завершился с ошибкой"
    }

    $exe = Join-Path $here "dist\ZESP-Voice-Setup.exe"
    if (-not (Test-Path $exe)) { throw "Не найден $exe" }
    $size = (Get-Item $exe).Length / 1MB
    Write-Host ("Готово: {0} ({1:N1} МБ)" -f $exe, $size)
} finally {
    Pop-Location
}

@echo off
rem Запуск приложения-установщика из этой папки (без сборки exe).
setlocal
cd /d "%~dp0"
where pyw >nul 2>nul
if not errorlevel 1 (
    start "" pyw -3 "setup_gui.py"
    exit /b
)
where pythonw >nul 2>nul
if not errorlevel 1 (
    start "" pythonw "setup_gui.py"
    exit /b
)
where python >nul 2>nul
if not errorlevel 1 (
    python "setup_gui.py"
    exit /b
)
echo Python 3.10+ не найден. Установите его с https://www.python.org/downloads/windows/
pause

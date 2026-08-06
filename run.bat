@echo off
setlocal
cd /d "%~dp0"

where uv >nul 2>nul
if errorlevel 1 (
    echo [Loi] Chua cai "uv" tren may nay.
    echo Cai tai: https://docs.astral.sh/uv/getting-started/installation/
    echo Sau khi cai xong, chay lai file nay.
    pause
    exit /b 1
)

echo Dang kiem tra / cai dependency (chi mat thoi gian lan dau)...
uv sync
if errorlevel 1 (
    echo [Loi] "uv sync" that bai, xem log o tren.
    pause
    exit /b 1
)

rem app/theater_pipeline.py va app/theater_planner.py in tieng Viet ra stdout;
rem console Windows mac dinh cp1252 khong encode duoc -> server crash ngay lan
rem fetch dau (xem PROJECT_MEMORY.md - Decisions). PYTHONUTF8=1 bat buoc o day.
set PYTHONUTF8=1

echo.
echo Dang mo trinh duyet (doi server khoi dong xong)...
start "" /min cmd /c "timeout /t 2 >nul & start "" http://localhost:8000"

echo Dang chay Genshin Theater Coach tai http://localhost:8000
echo Dong cua so nay se tat server. Nhan Ctrl+C de dung thu cong.
echo.
uv run uvicorn app.main:app --port 8000

if errorlevel 1 (
    echo.
    echo [Loi] Server bi thoat voi loi, xem log o tren.
    pause
)

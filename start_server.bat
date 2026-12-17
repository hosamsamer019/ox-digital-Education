@echo off
setlocal enabledelayedexpansion
title OX-DIGITAL Education - Local Development Launcher (127.0.0.1 ONLY)

:: ============================================================================
:: 1. Working Directory Resolution & Optional Flags
:: ============================================================================
set "SCRIPT_DIR=%~dp0"
if "%SCRIPT_DIR:~-1%"=="\" set "SCRIPT_DIR=%SCRIPT_DIR:~0,-1%"
cd /d "%SCRIPT_DIR%"

set "OPEN_BROWSER=1"
set "DO_PAUSE=1"
for %%A in (%*) do (
    if /i "%%~A"=="--no-browser" set "OPEN_BROWSER=0"
    if /i "%%~A"=="--no-pause" set "DO_PAUSE=0"
)

echo ============================================================================
echo   OX-DIGITAL Education - One-Click Local Full-Stack Launcher
echo   LOCAL DEVELOPMENT ONLY - 127.0.0.1 (NOT PUBLICLY ACCESSIBLE)
echo ============================================================================
echo   Workspace : %SCRIPT_DIR%
echo   Frontend  : http://127.0.0.1:5173
echo   Backend   : 127.0.0.1:4001 - 4005 (Proxied via Frontend /api)
echo ============================================================================
echo.

:: ============================================================================
:: 2. Prerequisite Verification
:: ============================================================================
echo [1/6] Checking Node.js, npm, Docker, dependencies, and local .env files...

where node >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Node.js was not found in PATH. Please install Node.js LTS.
    goto :fail
)

where npm >nul 2>&1
if errorlevel 1 (
    echo [ERROR] npm was not found in PATH. Please install Node.js LTS.
    goto :fail
)

where docker >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Docker CLI was not found in PATH. Please install Docker Desktop.
    goto :fail
)

docker info >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Docker Engine is not running. Please start Docker Desktop first.
    goto :fail
)

set "TSX_BIN=%SCRIPT_DIR%\node_modules\.bin\tsx.cmd"
set "VITE_BIN=%SCRIPT_DIR%\node_modules\.bin\vite.cmd"

if not exist "%TSX_BIN%" (
    echo [ERROR] Missing "%TSX_BIN%". Run npm install in workspace root first.
    goto :fail
)
if not exist "%VITE_BIN%" (
    echo [ERROR] Missing "%VITE_BIN%". Run npm install in workspace root first.
    goto :fail
)

for %%E in (
    ".env"
    "services\auth-service\.env"
    "services\user-service\.env"
    "services\ai-service\.env"
    "services\course-service\.env"
    "services\analytics-service\.env"
) do (
    if not exist "%SCRIPT_DIR%\%%~E" (
        echo [ERROR] Missing required local environment file: %%~E
        goto :fail
    )
)
echo [OK] Prerequisites verified.
echo.

:: ============================================================================
:: 3. Dedicated Local PostgreSQL (127.0.0.1:5435) & Redis (127.0.0.1:6385)
:: ============================================================================
echo [2/6] Verifying isolated local PostgreSQL and Redis containers...

call :ensure_container ox-digital-verify-postgres
if errorlevel 1 goto :fail

call :ensure_container ox-digital-verify-redis
if errorlevel 1 goto :fail

echo [INFO] Waiting for PostgreSQL readiness (ox-digital-verify-postgres)...
set /a PG_TRY=0
:wait_pg
set /a PG_TRY+=1
docker exec ox-digital-verify-postgres pg_isready -h 127.0.0.1 -p 5432 >nul 2>&1
if %errorlevel% equ 0 goto :pg_ready
if !PG_TRY! geq 20 (
    echo [ERROR] PostgreSQL did not become ready in time.
    goto :fail
)
ping -n 2 127.0.0.1 >nul
goto :wait_pg
:pg_ready
echo [OK] PostgreSQL ready at 127.0.0.1:5435 (ox_digital_disposable_verify).

echo [INFO] Waiting for Redis readiness (ox-digital-verify-redis)...
set /a RD_TRY=0
:wait_rd
set /a RD_TRY+=1
set "RD_RESP="
for /f "delims=" %%R in ('docker exec ox-digital-verify-redis redis-cli ping 2^>nul') do set "RD_RESP=%%R"
if /i "!RD_RESP!"=="PONG" goto :rd_ready
if !RD_TRY! geq 15 (
    echo [ERROR] Redis did not respond with PONG in time.
    goto :fail
)
ping -n 2 127.0.0.1 >nul
goto :wait_rd
:rd_ready
echo [OK] Redis ready at 127.0.0.1:6385.
echo.

:: ============================================================================
:: 4. Start All 5 Backend Microservices Strictly on 127.0.0.1
:: ============================================================================
echo [3/6] Starting all 5 local backend microservices (127.0.0.1 only)...

call :launch_backend_service "Auth Service" "services\auth-service" 4001 "http://127.0.0.1:4001/health"
if errorlevel 1 goto :fail

call :launch_backend_service "User Service" "services\user-service" 4002 "http://127.0.0.1:4002/health"
if errorlevel 1 goto :fail

call :launch_backend_service "AI Service" "services\ai-service" 4003 "http://127.0.0.1:4003/health"
if errorlevel 1 goto :fail

call :launch_backend_service "Course Service" "services\course-service" 4004 "http://127.0.0.1:4004/health"
if errorlevel 1 goto :fail

call :launch_backend_service "Analytics Service" "services\analytics-service" 4005 "http://127.0.0.1:4005/health"
if errorlevel 1 goto :fail

echo [INFO] Waiting for all 5 backend microservices to become healthy...
call :wait_http "Auth Service" "http://127.0.0.1:4001/health" 45
if errorlevel 1 goto :fail
call :wait_http "User Service" "http://127.0.0.1:4002/health" 45
if errorlevel 1 goto :fail
call :wait_http "AI Service" "http://127.0.0.1:4003/health" 45
if errorlevel 1 goto :fail
call :wait_http "Course Service" "http://127.0.0.1:4004/health" 45
if errorlevel 1 goto :fail
call :wait_http "Analytics Service" "http://127.0.0.1:4005/health" 45
if errorlevel 1 goto :fail

echo.

:: ============================================================================
:: 5. Start Frontend Vite Server Strictly on 127.0.0.1:5173 (Wired to Backend)
:: ============================================================================
echo [4/6] Starting local Frontend Vite server (127.0.0.1:5173)...

curl.exe --max-time 3 -fs -o nul "http://127.0.0.1:5173/" >nul 2>&1
if %errorlevel% equ 0 (
    echo [SKIP] Frontend already running and healthy at http://127.0.0.1:5173/
) else (
    call :check_port_conflict 5173 "Frontend"
    if errorlevel 1 goto :fail

    echo [START] Launching Frontend Vite server on 127.0.0.1:5173...
    set "VITE_AUTH_API_TARGET=http://127.0.0.1:4001"
    set "VITE_BACKEND_PROXY_URL=http://127.0.0.1:4002"
    set "VITE_AI_API_TARGET=http://127.0.0.1:4003"
    set "VITE_COURSE_API_TARGET=http://127.0.0.1:4004"
    set "VITE_ANALYTICS_API_TARGET=http://127.0.0.1:4005"
    set "PORT=5173"
    start "OX-DIGITAL Frontend (127.0.0.1:5173)" /D "%SCRIPT_DIR%\apps\frontend" cmd /k ""%VITE_BIN%" --host 127.0.0.1 --port 5173 --strictPort"
    call :wait_http "Frontend" "http://127.0.0.1:5173/" 45
    if errorlevel 1 goto :fail
)
echo.

:: ============================================================================
:: 6. Final Full-Stack Health & Frontend-to-Backend Proxy Verification
:: ============================================================================
echo [5/6] Verifying all backend services, frontend, and /api proxy connection...
for %%U in (
    "http://127.0.0.1:4001/health"
    "http://127.0.0.1:4002/health"
    "http://127.0.0.1:4003/health"
    "http://127.0.0.1:4004/health"
    "http://127.0.0.1:4005/health"
    "http://127.0.0.1:5173/"
) do (
    curl.exe --max-time 15 --retry 2 --retry-delay 1 -fs -o nul "%%~U" >nul 2>&1
    if errorlevel 1 (
        echo [ERROR] Final health verification failed for %%~U
        goto :fail
    )
)

set "PROXY_CODE="
for /f "delims=" %%C in ('curl.exe --max-time 15 -s -o nul -w "%%{http_code}" "http://127.0.0.1:5173/api/auth/me" 2^>nul') do set "PROXY_CODE=%%C"
if "!PROXY_CODE!"=="000" (
    echo [ERROR] Frontend-to-Backend proxy check failed ^(no response from /api/auth/me^).
    goto :fail
)
if "!PROXY_CODE!"=="502" (
    echo [ERROR] Frontend-to-Backend proxy returned 502 Bad Gateway.
    goto :fail
)
if "!PROXY_CODE!"=="504" (
    echo [ERROR] Frontend-to-Backend proxy returned 504 Gateway Timeout.
    goto :fail
)
echo [OK] All 6 local HTTP endpoints responded with HTTP 200.
echo [OK] Frontend-to-Backend Vite proxy verified (/api/auth/me -^> HTTP !PROXY_CODE!).
echo.

if "%OPEN_BROWSER%"=="1" (
    echo [6/6] Opening http://127.0.0.1:5173 in your default browser...
    start "" "http://127.0.0.1:5173"
) else (
    echo [6/6] Browser launch skipped via --no-browser flag.
)

echo.
echo ============================================================================
echo   OX-DIGITAL Education Local Full-Stack Environment is READY
echo   LOCAL DEVELOPMENT ONLY - NOT PUBLICLY ACCESSIBLE
echo ============================================================================
echo   Frontend          : http://127.0.0.1:5173
echo   Auth Service      : http://127.0.0.1:4001/health   (proxied at /api/auth)
echo   User Service      : http://127.0.0.1:4002/health   (proxied at /api)
echo   AI Service        : http://127.0.0.1:4003/health   (proxied at /api/ai)
echo   Course Service    : http://127.0.0.1:4004/health   (proxied at /api/courses)
echo   Analytics Service : http://127.0.0.1:4005/health   (proxied at /api/analytics)
echo   PostgreSQL        : 127.0.0.1:5435 (ox_digital_disposable_verify)
echo   Redis             : 127.0.0.1:6385
echo ============================================================================
echo   To stop all local services safely, double-click: stop_server.bat
echo ============================================================================
echo.
if "%DO_PAUSE%"=="1" (
    echo Press any key to close this launcher window...
    pause >nul
)
exit /b 0

:: ============================================================================
:: Helper Subroutines
:: ============================================================================

:ensure_container
set "C_NAME=%~1"
set "C_RUNNING="
for /f "delims=" %%S in ('docker inspect -f "{{.State.Running}}" %C_NAME% 2^>nul') do set "C_RUNNING=%%S"
if /i "%C_RUNNING%"=="true" (
    echo [SKIP] Container %C_NAME% is already running.
    exit /b 0
)
if /i "%C_RUNNING%"=="false" (
    echo [START] Starting existing isolated container %C_NAME%...
    docker start %C_NAME% >nul
    if errorlevel 1 (
        echo [ERROR] Failed to start container %C_NAME%.
        exit /b 1
    )
    exit /b 0
)
echo [ERROR] Isolated container %C_NAME% does not exist. Do not auto-recreate without authorization.
exit /b 1

:check_port_conflict
set "CHK_PORT=%~1"
set "CHK_NAME=%~2"
netstat -ano | findstr /R /C:":%CHK_PORT% .*LISTENING" >nul 2>&1
if %errorlevel% equ 0 (
    echo [ERROR] Port %CHK_PORT% is already occupied by another process, and %CHK_NAME% health check failed.
    echo [ERROR] Aborting safely without killing any unrelated process.
    exit /b 1
)
exit /b 0

:launch_backend_service
set "SVC_NAME=%~1"
set "SVC_REL=%~2"
set "SVC_PORT=%~3"
set "SVC_HEALTH=%~4"

curl.exe --max-time 3 -fs -o nul "%SVC_HEALTH%" >nul 2>&1
if %errorlevel% equ 0 (
    echo [SKIP] %SVC_NAME% already running and healthy on 127.0.0.1:%SVC_PORT%.
    exit /b 0
)

call :check_port_conflict %SVC_PORT% "%SVC_NAME%"
if errorlevel 1 exit /b 1

echo [START] Launching %SVC_NAME% on 127.0.0.1:%SVC_PORT%...
set "HOST=127.0.0.1"
set "PORT=%SVC_PORT%"
start "OX-DIGITAL %SVC_NAME% (127.0.0.1:%SVC_PORT%)" /D "%SCRIPT_DIR%\%SVC_REL%" cmd /k ""%TSX_BIN%" src/index.ts"
exit /b 0

:wait_http
set "W_NAME=%~1"
set "W_URL=%~2"
set "W_MAX=%~3"
set /a W_TRY=0
:wait_http_loop
set /a W_TRY+=1
curl.exe --max-time 3 -fs -o nul "%W_URL%" >nul 2>&1
if %errorlevel% equ 0 (
    echo [OK] %W_NAME% is healthy ^(%W_URL%^).
    exit /b 0
)
if !W_TRY! geq %W_MAX% (
    echo [ERROR] %W_NAME% failed to become healthy within timeout ^(%W_URL%^).
    exit /b 1
)
ping -n 2 127.0.0.1 >nul
goto :wait_http_loop

:fail
echo.
echo ============================================================================
echo   [FAIL] OX-DIGITAL Education local startup did not complete.
echo ============================================================================
echo.
if "%DO_PAUSE%"=="1" pause
exit /b 1

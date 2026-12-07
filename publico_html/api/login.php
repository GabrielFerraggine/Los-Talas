<?php
require __DIR__ . '/helpers.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') responder(405, ['error' => 'Método no permitido']);

$in   = json_decode(leer_cuerpo(16_384), true) ?: [];
$user = (string)($in['user'] ?? '');
$pass = (string)($in['password'] ?? '');
$clave = $_SERVER['REMOTE_ADDR'] . '|' . strtolower($user);

try {
    $intentoPermitido = registrar_intento($clave);
} catch (RuntimeException $error) {
    log_evento('error al registrar intento de login');
    responder(500, ['error' => 'No se pudo procesar el inicio de sesión']);
}

if (!$intentoPermitido) {
    log_evento('login bloqueado');
    responder(429, ['error' => 'Demasiados intentos. Pruebe en 15 minutos nuevamente.']);
}

$usuarios = json_decode((string)file_get_contents(PRIVADO . '/usuarios.json'), true) ?: [];
$u = null;
foreach ($usuarios as $x) {
    if ($x['user'] === $user) { $u = $x; break; }
}

$hash = $u['hash'] ?? password_hash('relleno', PASSWORD_DEFAULT);
$ok = password_verify($pass, $hash) && $u !== null;

if (!$ok) {
    log_evento('login fallido');
    responder(401, ['error' => 'Usuario o contraseña incorrectos']);
}

try {
    limpiar_fallos($clave);
} catch (RuntimeException $error) {
    log_evento('error al limpiar intentos de login');
    responder(500, ['error' => 'No se pudo procesar el inicio de sesión']);
}
session_regenerate_id(true);
$_SESSION['user'] = $u['user'];
$_SESSION['role'] = $u['role'];
$_SESSION['csrf'] = bin2hex(random_bytes(32));
log_evento('login ok');

responder(200, ['user' => $u['user'], 'role' => $u['role'], 'csrf' => $_SESSION['csrf']]);
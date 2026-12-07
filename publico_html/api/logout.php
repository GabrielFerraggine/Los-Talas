<?php
require __DIR__ . '/helpers.php';
if ($_SERVER['REQUEST_METHOD'] !== 'POST') responder(405, ['error' => 'Método no permitido']);
requiere_login();
requiere_csrf();
log_evento('logout');
$cookieParams = session_get_cookie_params();
$_SESSION = [];
session_destroy();
setcookie(session_name(), '', [
    'expires' => time() - 42000,
    'path' => $cookieParams['path'],
    'secure' => $cookieParams['secure'],
    'httponly' => $cookieParams['httponly'],
    'samesite' => $cookieParams['samesite'],
] + ($cookieParams['domain'] === '' ? [] : ['domain' => $cookieParams['domain']]));
responder(200, ['ok' => true]);
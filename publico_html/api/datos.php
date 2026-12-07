<?php
//Maneja los endpoints de la aplicacion
require __DIR__ . '/helpers.php';
requiere_login();

$ruta = PRIVADO . '/datos.json';

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $raw = (string)file_get_contents($ruta);
    responder(200, ['version' => sha1($raw), 'datos' => json_decode($raw, true)]);
}

if ($_SERVER['REQUEST_METHOD'] === 'PUT') {
    requiere_rol('editor');
    requiere_csrf();

    $body = leer_cuerpo(1_000_000);

    $in = json_decode($body, true);
    if (
        !is_array($in)
        || !isset($in['datos'], $in['version'])
        || !is_array($in['datos'])
        || !is_string($in['version'])
        || preg_match('/\A[a-f0-9]{40}\z/', $in['version']) !== 1
        || !isset($in['datos']['campagnas'], $in['datos']['listaCultivos'])
        || !is_array($in['datos']['campagnas'])
        || !is_array($in['datos']['listaCultivos'])
    ) {
        responder(400, ['error' => 'JSON inválido']);
    }
    foreach ($in['datos']['listaCultivos'] as $cultivo) {
        if (!is_string($cultivo)) responder(400, ['error' => 'JSON inválido']);
    }

    //Bloqueo para que dos guardados simultáneos no se pisen
    $lock = fopen(PRIVADO . '/datos.lock', 'c');
    flock($lock, LOCK_EX);

    $actual = (string)file_get_contents($ruta);
    if (!hash_equals(sha1($actual), (string)$in['version'])) {
        responder(409, ['error' => 'El archivo cambió. Recargá antes de guardar.']);
    }

    $directorioBackups = PRIVADO . '/backups';
    if (!is_dir($directorioBackups) && !mkdir($directorioBackups, 0700, true) && !is_dir($directorioBackups)) {
        responder(500, ['error' => 'No se pudo crear el directorio de respaldos']);
    }
    copy($ruta, $directorioBackups . '/datos_' . date('Ymd_His') . '.json');

    $tmp = $ruta . '.tmp';
    file_put_contents($tmp, json_encode($in['datos'], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
    rename($tmp, $ruta);

    log_evento('guardó datos.json');
    responder(200, ['ok' => true, 'version' => sha1_file($ruta)]);
}

responder(405, ['error' => 'Método no permitido']);
<?php
//Funciones helper para el servidor
declare(strict_types=1);

const PRIVADO = __DIR__ . '/../../privado';
const MAX_INTENTOS = 5;
const VENTANA_BLOQUEO = 900;//15 minutos

header('Cache-Control: no-store');
header_remove('X-Powered-By');

if (!is_dir(PRIVADO)) {
    http_response_code(500);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['error' => 'Directorio privado no encontrado'], JSON_UNESCAPED_UNICODE);
    exit;
}

session_set_cookie_params([
    'lifetime' => 0,
    'path'     => '/',
    'secure'   => true,
    'httponly' => true,
    'samesite' => 'Strict',
]);
session_start();

header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');

function responder(int $codigo, array $cuerpo): never {
    http_response_code($codigo);
    echo json_encode($cuerpo, JSON_UNESCAPED_UNICODE);
    exit;
}

function leer_cuerpo(int $maxBytes): string {
    $stream = fopen('php://input', 'rb');
    if ($stream === false) responder(400, ['error' => 'No se pudo leer la solicitud']);

    $cuerpo = stream_get_contents($stream, $maxBytes + 1);
    fclose($stream);
    if ($cuerpo === false) responder(400, ['error' => 'No se pudo leer la solicitud']);
    if (strlen($cuerpo) > $maxBytes) responder(413, ['error' => 'Archivo demasiado grande']);

    return $cuerpo;
}

function log_evento(string $evento): void {
    $evento = str_replace(["\r", "\n", "\0"], ' ', $evento);
    $linea = sprintf("%s | %s\n", date('Y-m-d H:i:s'), $evento);
    file_put_contents(PRIVADO . '/log.txt', $linea, FILE_APPEND | LOCK_EX);
}

function requiere_login(): void {
    if (empty($_SESSION['user'])) responder(401, ['error' => 'No autenticado']);
}

function requiere_rol(string $rol): void {
    if (($_SESSION['role'] ?? '') !== $rol) responder(403, ['error' => 'Sin permiso']);
}

function requiere_csrf(): void {
    $token = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
    if (!hash_equals($_SESSION['csrf'] ?? '', $token)) {
        responder(403, ['error' => 'Token CSRF inválido']);
    }
}

function modificar_intentos(callable $modificar): mixed {
    $archivo = fopen(PRIVADO . '/intentos.json', 'c+');
    if ($archivo === false) {
        throw new RuntimeException('No se pudo abrir el archivo de intentos');
    }
    if (!flock($archivo, LOCK_EX)) {
        fclose($archivo);
        throw new RuntimeException('No se pudo bloquear el archivo de intentos');
    }

    try {
        rewind($archivo);
        $contenido = stream_get_contents($archivo);
        if ($contenido === false) {
            throw new RuntimeException('No se pudo leer el archivo de intentos');
        }

        if ($contenido === '') {
            $intentos = [];
        } else {
            $intentos = json_decode($contenido, true);
            if (!is_array($intentos) || json_last_error() !== JSON_ERROR_NONE) {
                throw new RuntimeException('El archivo de intentos no contiene JSON válido');
            }
        }

        $resultado = $modificar($intentos);
        $json = json_encode($intentos);
        if ($json === false) {
            throw new RuntimeException('No se pudieron codificar los intentos');
        }

        if (!ftruncate($archivo, 0)) {
            throw new RuntimeException('No se pudo vaciar el archivo de intentos');
        }
        rewind($archivo);
        if (fwrite($archivo, $json) !== strlen($json) || !fflush($archivo)) {
            throw new RuntimeException('No se pudieron guardar los intentos');
        }

        return $resultado;
    } finally {
        flock($archivo, LOCK_UN);
        fclose($archivo);
    }
}

function registrar_intento(string $clave): bool {
    return modificar_intentos(static function (array &$intentos) use ($clave): bool {
        $ahora = time();
        $registro = $intentos[$clave] ?? ['n' => 0, 't' => 0];
        if (!is_array($registro) || !isset($registro['n'], $registro['t'])
            || !is_int($registro['n']) || !is_int($registro['t'])) {
            throw new RuntimeException('El contador de intentos no es válido');
        }
        if ($ahora - $registro['t'] >= VENTANA_BLOQUEO) {
            $registro = ['n' => 0, 't' => 0];
        }
        if ($registro['n'] >= MAX_INTENTOS) {
            return false;
        }

        $intentos[$clave] = ['n' => $registro['n'] + 1, 't' => $ahora];
        return true;
    });
}

function limpiar_fallos(string $clave): void {
    modificar_intentos(static function (array &$intentos) use ($clave): void {
        unset($intentos[$clave]);
    });
}

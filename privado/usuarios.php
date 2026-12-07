<?php
$usuarios = [
    ['user' => 'editor1', 'pass' => 'test1', 'role' => 'editor'],
    ['user' => 'lector1', 'pass' => 'test2', 'role' => 'lector'],
];

$salida = array_map(fn($u) => [
    'user' => $u['user'],
    'hash' => password_hash($u['pass'], PASSWORD_DEFAULT),
    'role' => $u['role'],
], $usuarios);

file_put_contents(__DIR__ . '/usuarios.json', json_encode($salida, JSON_PRETTY_PRINT));
echo "privado/usuarios.json generado\n";
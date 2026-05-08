<?php
$host = "localhost";
$usuario_db = "root";
$password_db = "123456";
$nombre_db = "bank_service";

$puerto_db = 3306;
$conexion = mysqli_connect($host, $usuario_db, $password_db, $nombre_db, $puerto_db);

if (!$conexion) {
    http_response_code(500);
    echo json_encode([
        "exito" => false,
        "mensaje" => "Error de conexión a la base de datos: " . mysqli_connect_error()
    ]);
    exit();
}

mysqli_set_charset($conexion, "utf8mb4");

header("Content-Type: application/json; charset=utf-8");
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: GET, POST, OPTIONS");
header("Access-Control-Allow-Headers: Content-Type");

if (!defined('BANK_API_BASE')) {
    define('BANK_API_BASE', 'http://localhost:9090');
}

?>

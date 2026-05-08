<?php
require_once 'config.php';

$sql = "SELECT id, nombre, precio, descripcion, imagen_url FROM productos ORDER BY nombre ASC";
$resultado = mysqli_query($conexion, $sql);

if (!$resultado) {
    http_response_code(500);
    echo json_encode([
        'exito' => false,
        'mensaje' => 'Error al obtener productos'
    ]);
    mysqli_close($conexion);
    exit;
}

$productos = mysqli_fetch_all($resultado, MYSQLI_ASSOC);

echo json_encode([
    'exito' => true,
    'productos' => $productos,
    'total_productos' => count($productos)
]);

mysqli_close($conexion);

?>

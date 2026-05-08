<?php
require_once 'config.php';

$sql = "SELECT g.id,g.usuario,g.producto_id,p.nombre AS producto_nombre,p.imagen_url,g.monto,g.descripcion,g.fecha,g.tamalbit_ganados
        FROM gastos g LEFT JOIN productos p ON g.producto_id=p.id
        ORDER BY g.fecha DESC";

$res = mysqli_query($conexion,$sql);
if (!$res) { http_response_code(500); echo json_encode(['exito'=>false,'mensaje'=>'Error DB']); mysqli_close($conexion); exit; }

$gastos = mysqli_fetch_all($res, MYSQLI_ASSOC);
echo json_encode(['exito'=>true,'gastos'=>$gastos,'total_gastos'=>count($gastos)]);
mysqli_close($conexion);

?>

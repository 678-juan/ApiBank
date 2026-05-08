<?php
// procesar_pedido.php
// Procesa un checkout completo: valida carrito, recalcula precios desde DB,
// llama al servicio bancario para deducir el total y guarda los registros en `gastos`.

require_once 'config.php'; // establece $conexion y cabeceras

function fail_response($mensaje, $codigo = 400, $extra = []) {
    http_response_code($codigo);
    echo json_encode(array_merge(['exito' => false, 'mensaje' => $mensaje], $extra));
    exit;
}

// --- Leer entrada (solo validaciones esenciales) ---
$body = json_decode(file_get_contents('php://input'), true) ?: [];
$personId = trim($body['personId'] ?? '');
$carrito = is_array($body['carrito'] ?? null) ? $body['carrito'] : [];
$descripcion = trim($body['descripcion'] ?? '');

if ($personId === '') {
    fail_response('personId requerido');
}

// --- Obtener lista de productos del carrito ---
$ids = [];
foreach ($carrito as $it) {
    $id = intval($it['producto_id'] ?? 0);
    if ($id > 0) $ids[$id] = true;
}

if (count($ids) === 0) {
    fail_response('carrito vacío');
}

$idsList = implode(',', array_keys($ids));

// --- Traer productos en una sola consulta ---
$res = mysqli_query($conexion, "SELECT id,nombre,precio FROM productos WHERE id IN ($idsList)");
$prodMap = [];
while ($r = mysqli_fetch_assoc($res)) { $prodMap[intval($r['id'])] = $r; }

// --- Calcular total y tamalbits ---
$total = 0.0; $toInsert = [];
$TAMALBIT_POR_CADA_PESOS = 10; $PRODUCTO_TAMALBIT = 'orejas de pollo';
foreach ($carrito as $it) {
    $pid = intval($it['producto_id']); $qty = max(0,intval($it['cantidad'])); if ($qty<=0) continue;
    if (!isset($prodMap[$pid])) continue;
    $p = $prodMap[$pid]; $line = floatval($p['precio'])*$qty; $total += $line;
    $tamal = (stripos($p['nombre'],$PRODUCTO_TAMALBIT)!==false) ? intval(floor($line/$TAMALBIT_POR_CADA_PESOS)) : 0;
    $toInsert[] = ['producto_id'=>$pid,'monto'=>$line,'descripcion'=>$descripcion?:($p['nombre'].' x'.$qty),'tamal'=>$tamal];
}
if ($total <= 0 || count($toInsert) === 0) fail_response('No hay productos válidos en el carrito');

// --- Llamada al servicio bancario ---
function bank_deduct($personId,$amount,$reason){
    $url = rtrim(BANK_API_BASE, '/') . '/api/account/' . rawurlencode($personId) . '/deduct';
    $ch = curl_init($url);
    curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER=>true, CURLOPT_CUSTOMREQUEST=>'POST', CURLOPT_HTTPHEADER=>['Content-Type: application/json'], CURLOPT_POSTFIELDS=>json_encode(['amount'=>$amount,'reason'=>$reason]), CURLOPT_TIMEOUT=>10]);
    $resp = curl_exec($ch); $status = curl_getinfo($ch,CURLINFO_HTTP_CODE); curl_close($ch);
    return ['status'=>$status,'body'=>json_decode($resp,true)];
}

$bank = bank_deduct($personId,$total,$descripcion?:'Compra');
if ($bank['status']<200 || $bank['status']>=300) fail_response('Error al deducir saldo', 400, ['detalle' => $bank['body']]);

// --- Guardar gastos en transacción ---
mysqli_begin_transaction($conexion);
$ins = mysqli_prepare($conexion,'INSERT INTO gastos (usuario,producto_id,monto,descripcion,fecha,tamalbit_ganados) VALUES (?,?,?,?,NOW(),?)');
if (!$ins) {
    mysqli_rollback($conexion);
    fail_response('Error interno DB', 500);
}
foreach ($toInsert as $row) {
    mysqli_stmt_bind_param($ins,'sidsi',$personId,$row['producto_id'],$row['monto'],$row['descripcion'],$row['tamal']);
    if (!mysqli_stmt_execute($ins)) {
        mysqli_stmt_close($ins);
        mysqli_rollback($conexion);
        fail_response('Error guardando gasto', 500);
    }
}
mysqli_stmt_close($ins); mysqli_commit($conexion);

// --- Responder ---
$out = ['exito'=>true,'mensaje'=>'Pedido procesado','total'=>$total,'gastos_guardados'=>count($toInsert)];
if (is_array($bank['body'])) {
    if (isset($bank['body']['balance'])) $out['newBalance']=$bank['body']['balance'];
    elseif (isset($bank['body']['account']['balance'])) $out['newBalance']=$bank['body']['account']['balance'];
}
http_response_code(201); echo json_encode($out);
mysqli_close($conexion);

?>

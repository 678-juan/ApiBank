<?php
// Devuelve información de cuenta desde el servicio bank (server-side)
// Uso: api_get_account.php?personId=240220231039

require_once 'config.php';

$personId = trim($_GET['personId'] ?? '');
if ($personId === '') {
    http_response_code(400);
    echo json_encode(["error" => "personId requerido"]);
    exit;
}

$url = rtrim(BANK_API_BASE, '/') . '/api/account/' . rawurlencode($personId);

$ch = curl_init($url);
curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_TIMEOUT => 10
]);

$response = curl_exec($ch);
if ($response === false) {
    http_response_code(502);
    echo json_encode(["error" => curl_error($ch)]);
    curl_close($ch);
    exit;
}

$status = curl_getinfo($ch, CURLINFO_HTTP_CODE);
curl_close($ch);
http_response_code($status);
// re-emitir el body (ya es JSON desde el servicio)
echo $response;

?>
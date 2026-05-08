// Configuración central de rutas y reglas del negocio.
const CONFIG = {
    ACCOUNT_GET_PHP: 'php/obtener_cuenta.php',
    PHP_URL: 'php/'
};

// Estado global de la pantalla.
let saldoActual = 0;
let tamalbitsTotal = 0;
let gastosRegistrados = [];
let currentPersonId = null;
let productosDisponibles = [];
let carrito = [];

// Inicializa eventos según la página actual.
document.addEventListener('DOMContentLoaded', () => {
    leerPersonaDesdeURL();

    const esIndexHTML = !!document.getElementById('productosContainer');
    const esHistorialHTML = !!document.getElementById('gastosContainer');

    if (esIndexHTML) {
        // Carga el menú al entrar al index.
        cargarProductos();

        // Envía el carrito al hacer checkout.
        const formCarrito = document.getElementById('formCarrito');
        if (formCarrito) formCarrito.addEventListener('submit', handleCarritoSubmit);

        // Limpia el carrito manualmente.
        const btnLimpiar = document.getElementById('btnLimpiarCarrito');
        if (btnLimpiar) btnLimpiar.addEventListener('click', limpiarCarrito);

        // Captura clicks en productos para agregarlos al carrito.
        const productosContainer = document.getElementById('productosContainer');
        if (productosContainer) {
            productosContainer.addEventListener('click', e => {
                const btn = e.target.closest('.btn-agregar');
                if (!btn) return;
                agregarAlCarrito(
                    Number(btn.dataset.productoId),
                    btn.dataset.productoNombre,
                    Number(btn.dataset.productoPrecio),
                    btn.dataset.productoImagen
                );
            });
        }

        // Captura cambios de cantidad y eliminación dentro del carrito.
        const carritoItems = document.getElementById('carritoItems');
        if (carritoItems) {
            carritoItems.addEventListener('click', e => {
                const btn = e.target.closest('button[data-producto-id]');
                if (!btn) return;
                const productoId = Number(btn.dataset.productoId);
                if (btn.classList.contains('btn-menos')) return cambiarCantidad(productoId, getCarritoItem(productoId).cantidad - 1);
                if (btn.classList.contains('btn-mas')) return cambiarCantidad(productoId, getCarritoItem(productoId).cantidad + 1);
                if (btn.classList.contains('carrito-item-eliminar')) return eliminarDelCarrito(productoId);
            });
        }
    }

    if (esHistorialHTML) {
        // Carga el historial de compras.
        cargarGastos();
    }

    // Vincula el botón para cargar la persona por su ID.
    const btnCargar = document.getElementById('btnCargarPersona');
    if (btnCargar) {
        btnCargar.addEventListener('click', () => {
            const pid = document.getElementById('personIdInput').value.trim();
            if (pid) setPersonId(pid);
        });
    }
});

// Consulta el saldo del cliente en el backend PHP.
async function obtenerSaldoAPI(personId) {
    try {
        const pid = personId || currentPersonId;
        if (!pid) return;

        const response = await fetch(`${CONFIG.ACCOUNT_GET_PHP}?personId=${encodeURIComponent(pid)}`);
        if (!response.ok) throw new Error(`Error: ${response.status} ${response.statusText}`);

        const data = await response.json();

        saldoActual = Number(data.balance || data?.account?.balance || 0);
        const nameEl = document.getElementById('personaNombre');
        if (nameEl && (data.name || data.personId)) nameEl.textContent = data.name || `ID: ${data.personId}`;
        const saldoEl = document.getElementById('saldoActual');
        if (saldoEl) saldoEl.textContent = `$${saldoActual.toFixed(2)}`;
    } catch (error) {
        console.error('Error al obtener saldo:', error);
        mostrarMensaje('Error al conectar con el banco.', 'error');
    }
}

// Obtiene el catálogo de productos desde PHP.
async function cargarProductos() {
    try {
        const contenedor = document.getElementById('productosContainer');
        if (!contenedor) return;

        const response = await fetch(`${CONFIG.PHP_URL}obtener_productos.php`);
        const data = await response.json();

        if (!data.exito) throw new Error(data.mensaje);
        productosDisponibles = data.productos;
        mostrarProductos(data.productos);
    } catch (error) {
        console.error('Error al cargar productos:', error);
    }
}

// Dibuja las tarjetas de productos en el menú.
function mostrarProductos(productos) {
    const contenedor = document.getElementById('productosContainer');
    if (!contenedor) return;

    contenedor.innerHTML = '';

    if (!productos.length) {
        contenedor.innerHTML = '<p class="loading">No hay productos disponibles</p>';
        return;
    }

    contenedor.append(...productos.map(crearTarjetaProducto));
}

// Construye una tarjeta visual para un producto.
function crearTarjetaProducto(producto) {
    const card = document.createElement('div');
    card.className = 'producto-card';
    
    card.innerHTML = `
        <img src="${producto.imagen_url || 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 200 200%22%3E%3Crect fill=%22%23ccc%22 width=%22200%22 height=%22200%22/%3E%3C/svg%3E'}" alt="${producto.nombre}" class="producto-imagen" onerror="this.src='data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 200 200%22%3E%3Crect fill=%22%23ccc%22 width=%22200%22 height=%22200%22/%3E%3Ctext x=%2250%25%22 y=%2250%25%22 text-anchor=%22middle%22 dy=%22.3em%22%3EImagen%3C/text%3E%3C/svg%3E'">
        <div class="producto-info">
            <div class="producto-nombre">${producto.nombre}</div>
            <div class="producto-precio">$${parseFloat(producto.precio).toFixed(2)}</div>
            <div class="producto-descripcion">${producto.descripcion || ''}</div>
            <button type="button" class="btn-agregar" data-producto-id="${producto.id}" data-producto-nombre="${producto.nombre}" data-producto-precio="${producto.precio}" data-producto-imagen="${producto.imagen_url || ''}">
                + Agregar al Carrito
            </button>
        </div>
    `;
    return card;
}

// Obtiene el historial de gastos/pedidos desde PHP.
async function cargarGastos() {
    try {
        const contenedor = document.getElementById('gastosContainer');
        const response = await fetch(`${CONFIG.PHP_URL}obtener_gastos.php`);
        const data = await response.json();

        if (!data.exito) throw new Error(data.mensaje);
        gastosRegistrados = data.gastos;
        if (contenedor) mostrarGastos(gastosRegistrados);
        calcularTamalbitsTotal();
    } catch (error) {
        console.error('Error al cargar gastos:', error);
    }
}

// Agrega un producto al carrito o aumenta su cantidad si ya existe.
function agregarAlCarrito(productoId, nombre, precio, imagenUrl) {
    const itemExistente = carrito.find(item => item.producto_id === productoId);

    if (itemExistente) itemExistente.cantidad += 1;
    else carrito.push({ producto_id: productoId, nombre, precio, cantidad: 1, imagen_url: imagenUrl });

    actualizarVistaCarrito();
}

// Elimina por completo un producto del carrito.
function eliminarDelCarrito(productoId) {
    carrito = carrito.filter(item => item.producto_id !== productoId);
    actualizarVistaCarrito();
}

// Cambia la cantidad de un producto; si llega a 0, lo quita.
function cambiarCantidad(productoId, cantidad) {
    const item = carrito.find(i => i.producto_id === productoId);
    if (item) {
        if (cantidad <= 0) eliminarDelCarrito(productoId);
        else {
            item.cantidad = cantidad;
            actualizarVistaCarrito();
        }
    }
}

// Vacía el carrito y avisa al usuario.
function limpiarCarrito() {
    if (carrito.length === 0) {
        mostrarMensaje('El carrito ya está vacío', 'info');
        return;
    }

    carrito = [];
    actualizarVistaCarrito();
    mostrarMensaje('Carrito limpiado', 'success');
}

// Redibuja el carrito y recalcula el total visible.
function actualizarVistaCarrito() {
    const contenedor = document.getElementById('carritoItems');
    const botonCheckout = document.querySelector('.btn-checkout');
    if (!contenedor || !botonCheckout) return;

    if (carrito.length === 0) {
        contenedor.innerHTML = '<p class="carrito-vacio">El carrito está vacío</p>';
        const subtotalEl = document.getElementById('carritoSubtotal');
        const totalEl = document.getElementById('carritoTotal');
        if (subtotalEl) subtotalEl.textContent = '$0.00';
        if (totalEl) totalEl.textContent = '$0.00';
        botonCheckout.disabled = true;
        return;
    }

    contenedor.innerHTML = '';

    let subtotal = 0;

    carrito.forEach(item => {
        const itemTotal = item.precio * item.cantidad;
        subtotal += itemTotal;

        const itemDiv = document.createElement('div');
        itemDiv.className = 'carrito-item';
        itemDiv.innerHTML = `
            <div class="carrito-item-info">
                <div class="carrito-item-nombre">${item.nombre}</div>
                <div class="carrito-item-cantidad">
                    <button type="button" class="btn-menos" data-producto-id="${item.producto_id}">−</button>
                    <span>${item.cantidad}</span>
                    <button type="button" class="btn-mas" data-producto-id="${item.producto_id}">+</button>
                </div>
            </div>
            <div class="carrito-item-precio">$${itemTotal.toFixed(2)}</div>
            <button type="button" class="carrito-item-eliminar" data-producto-id="${item.producto_id}">Eliminar</button>
        `;
        contenedor.appendChild(itemDiv);
    });

    const subtotalEl = document.getElementById('carritoSubtotal');
    const totalEl = document.getElementById('carritoTotal');
    if (subtotalEl) subtotalEl.textContent = `$${subtotal.toFixed(2)}`;
    if (totalEl) totalEl.textContent = `$${subtotal.toFixed(2)}`;
    botonCheckout.disabled = false;
}

// Calcula el total numérico del carrito.
function calcularTotalCarrito() {
    return carrito.reduce((total, item) => total + (item.precio * item.cantidad), 0);
}

// Envía el pedido completo al backend para procesarlo y guardarlo.
async function handleCarritoSubmit(e) {
    e.preventDefault();

    if (carrito.length === 0) return mostrarMensaje('El carrito está vacío', 'error');
    if (!currentPersonId) return mostrarMensaje('Por favor carga tu código de cliente primero', 'error');

    const descripcion = document.getElementById('descripcionCarrito').value;
    const totalPedido = calcularTotalCarrito();

    try {
        const payload = { personId: currentPersonId, carrito: carrito.map(i => ({ producto_id: i.producto_id, cantidad: i.cantidad })), descripcion };
        const response = await fetch(`${CONFIG.PHP_URL}procesar_pedido.php`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        const result = await response.json();
        if (!response.ok || !result.exito) throw new Error(result.mensaje || `Error procesando pedido (${response.status})`);

        if (result.newBalance !== undefined && result.newBalance !== null) {
            saldoActual = parseFloat(result.newBalance) || 0;
            const saldoEl = document.getElementById('saldoActual');
            if (saldoEl) saldoEl.textContent = `$${saldoActual.toFixed(2)}`;
        } else {
            obtenerSaldoAPI(currentPersonId);
        }

        mostrarMensaje(`✅ Pedido de $${totalPedido.toFixed(2)} registrado (${result.gastos_guardados || 0} items)`, 'success');
        limpiarCarrito();
        document.getElementById('formCarrito')?.reset();
        cargarGastos();
    } catch (error) {
        console.error('Error al procesar carrito:', error);
        mostrarMensaje('Error: ' + error.message, 'error');
    }
}

// Guarda el ID actual de la persona y sincroniza saldo/historial.
function setPersonId(pid) {
    currentPersonId = pid;

    const usuarioInput = document.getElementById('usuario');
    if (usuarioInput) usuarioInput.value = pid;

    const inputPersonId = document.getElementById('personIdInput');
    if (inputPersonId) inputPersonId.value = pid;

    actualizarLinksNavegacion(pid);

    obtenerSaldoAPI(pid);
    cargarGastos();
}

// Suma los Tamalbits del usuario actual en su historial.
function calcularTamalbitsTotal() {
    if (!currentPersonId) {
        tamalbitsTotal = 0;
        const tamalbitsEl = document.getElementById('tamalbitsTotal');
        if (tamalbitsEl) tamalbitsEl.textContent = tamalbitsTotal;
        return;
    }

    tamalbitsTotal = gastosRegistrados.reduce((total, gasto) => {
        if (String(gasto.usuario) === String(currentPersonId)) return total + (parseInt(gasto.tamalbit_ganados) || 0);
        return total;
    }, 0);

    const tamalbitsEl = document.getElementById('tamalbitsTotal');
    if (tamalbitsEl) tamalbitsEl.textContent = tamalbitsTotal;
}

// Dibuja cada pedido del historial en pantalla.
function mostrarGastos(gastos) {
    const contenedor = document.getElementById('gastosContainer');
    if (!contenedor) return;

    contenedor.innerHTML = '';

    if (!gastos.length) {
        contenedor.innerHTML = '<p class="loading">No hay gastos registrados aún</p>';
        return;
    }

    contenedor.append(...gastos.map(crearTarjetaGasto));
}

// Construye la tarjeta visual de un pedido guardado.
function crearTarjetaGasto(gasto) {
    const card = document.createElement('div');
    const tieneTabalbit = parseInt(gasto.tamalbit_ganados) > 0;
    card.className = tieneTabalbit ? 'gasto-card tamalbit-earned' : 'gasto-card';

    // Formatea la fecha para lectura humana.
    const fecha = new Date(gasto.fecha);
    const fechaFormato = fecha.toLocaleDateString('es-ES', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    // Usa una imagen genérica si el producto no tiene foto.
    const imagenUrl = gasto.imagen_url || 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 150 150%22%3E%3Crect fill=%22%23E8D5C4%22 width=%22150%22 height=%22150%22/%3E%3Ctext x=%2250%25%22 y=%2250%25%22 text-anchor=%22middle%22 dy=%22.3em%22 fill=%22%23999%22 font-size=%2214%22%3EProducto%3C/text%3E%3C/svg%3E';

    card.innerHTML = `
        <img src="${imagenUrl}" alt="${gasto.producto_nombre}" class="gasto-imagen" onerror="this.src='data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 150 150%22%3E%3Crect fill=%22%23E8D5C4%22 width=%22150%22 height=%22150%22/%3E%3Ctext x=%2250%25%22 y=%2250%25%22 text-anchor=%22middle%22 dy=%22.3em%22 fill=%22%23999%22%3EImagen%3C/text%3E%3C/svg%3E'">
        <div class="gasto-content">
            <div class="gasto-header">
                <span class="gasto-usuario">${gasto.usuario}</span>
                <span class="gasto-monto">-$${parseFloat(gasto.monto).toFixed(2)}</span>
                <span class="gasto-fecha">${fechaFormato}</span>
            </div>
            <div class="gasto-details">
                <div class="detail-item">
                    <span class="detail-label">Producto:</span>
                    <span class="detail-value">${gasto.producto_nombre || 'N/A'}</span>
                </div>
                <div class="detail-item">
                    <span class="detail-label">Tipo:</span>
                    <span class="detail-value">Comida</span>
                </div>
            </div>
            ${gasto.descripcion ? `
                <div class="gasto-descripcion">
                    ${gasto.descripcion}
                </div>
            ` : ''}
            ${tieneTabalbit ? `
                <div class="tamalbit-badge">
                    +${gasto.tamalbit_ganados} Tamalbit${gasto.tamalbit_ganados > 1 ? 's' : ''}
                </div>
            ` : ''}
        </div>
    `;
    
    return card;
}

// Muestra mensajes temporales de estado o error.
function mostrarMensaje(texto, tipo) {
    const elementoMensaje = document.getElementById('mensaje');
    if (!elementoMensaje) return;

    elementoMensaje.className = 'mensaje';
    elementoMensaje.classList.add(tipo);
    elementoMensaje.textContent = texto;
    elementoMensaje.style.display = 'block';
    setTimeout(() => {
        elementoMensaje.style.display = 'none';
    }, 5000);
}

// Devuelve el item del carrito por ID para leer su cantidad actual.
function getCarritoItem(productoId) {
    return carrito.find(item => item.producto_id === productoId) || { cantidad: 1 };
}

// Lee el personId desde la URL para mantener el usuario activo entre páginas.
function leerPersonaDesdeURL() {
    const params = new URLSearchParams(window.location.search);
    const pid = params.get('personId');
    if (pid && !currentPersonId) setPersonId(pid);
}

// Mantiene el personId en los enlaces entre menú e historial.
function actualizarLinksNavegacion(pid) {
    document.querySelectorAll('a[href*="historial.html"]').forEach(link => {
        link.href = `historial.html?personId=${encodeURIComponent(pid)}`;
    });

    document.querySelectorAll('a[href*="index.html"]').forEach(link => {
        link.href = `index.html?personId=${encodeURIComponent(pid)}`;
    });
}



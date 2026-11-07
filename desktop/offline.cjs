document.getElementById('retry').addEventListener('click', () => {
  document.getElementById('status').textContent = 'Підключаємося…';
  window.lelekaDesktop.reconnect().catch(() => { document.getElementById('status').textContent = 'З’єднання поки немає. Спробуй пізніше.'; });
});

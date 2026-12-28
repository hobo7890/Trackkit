// Bestätigungs-Dialog

const confirmModal = document.getElementById('confirmModal');
let pendingConfirmCallback = null;

export function openConfirm(title, desc, onConfirm) {
  document.getElementById('confirmModalTitle').textContent = title;
  document.getElementById('confirmModalDesc').textContent = desc;
  pendingConfirmCallback = onConfirm;
  confirmModal.classList.remove('hidden');
  confirmModal.classList.add('flex');
}
function closeConfirm() {
  confirmModal.classList.add('hidden');
  confirmModal.classList.remove('flex');
  pendingConfirmCallback = null;
}
document.getElementById('confirmCancelBtn').addEventListener('click', closeConfirm);
document.getElementById('confirmDeleteBtn').addEventListener('click', function () {
  var cb = pendingConfirmCallback;
  closeConfirm();
  if (typeof cb === 'function') cb();
});

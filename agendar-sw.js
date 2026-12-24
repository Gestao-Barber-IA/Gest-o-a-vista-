// Service worker do link de agendamento (só /agendar…): permite ao Android oferecer "Instalar app" em um toque.
// Não guarda nada em cache: tudo vem sempre da rede.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});

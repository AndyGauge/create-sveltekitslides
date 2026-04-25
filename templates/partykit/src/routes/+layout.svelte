<script>
  // Layout with PartyKit phone↔laptop sync wired in. Set
  // VITE_PARTYKIT_HOST in .env.local after `npm run party:deploy`.
  // If unset, the site still works — just no cross-device sync.

  import { onMount } from 'svelte';
  import { onNavigate, afterNavigate, goto } from '$app/navigation';
  import { base } from '$app/paths';
  import '../app.css';

  let { children } = $props();

  // ── view-transition crossfade ──
  onNavigate((navigation) => {
    if (typeof document === 'undefined' || !document.startViewTransition) return;

    const fromIdx = orderFromUrl(navigation.from?.url?.pathname);
    const toIdx = orderFromUrl(navigation.to?.url?.pathname);
    const back = fromIdx !== null && toIdx !== null && toIdx < fromIdx;
    document.documentElement.dataset.direction = back ? 'back' : 'forward';

    return new Promise((resolve) => {
      document.startViewTransition(async () => {
        resolve();
        await navigation.complete;
      });
    });
  });

  function orderFromUrl(path) {
    if (!path) return null;
    if (path === '/' || path === '') return -1;
    const m = path.match(/\/(\d{2})/);
    return m ? parseInt(m[1], 10) : null;
  }

  // ── PartyKit page-sync ──
  let socket = $state(null);
  let suppressNextBroadcast = false;
  const ROOM = '{{partykitRoom}}';

  onMount(async () => {
    const host = import.meta.env.VITE_PARTYKIT_HOST;
    if (!host) return;

    const { default: PartySocket } = await import('partysocket');
    socket = new PartySocket({ host, room: ROOM });

    socket.addEventListener('message', (e) => {
      let msg;
      try { msg = JSON.parse(e.data); } catch { return; }
      if (msg?.type !== 'state' || typeof msg.page !== 'string') return;

      const target = msg.page === '00' ? '/' : '/' + msg.page;
      const currentPath = window.location.pathname.replace(base, '') || '/';
      if (currentPath === target) return;

      suppressNextBroadcast = true;
      goto(base + target);
    });
  });

  afterNavigate(({ to }) => {
    if (!socket || socket.readyState !== 1) return;
    if (suppressNextBroadcast) {
      suppressNextBroadcast = false;
      return;
    }
    const path = to?.url?.pathname || '/';
    const stripped = path.replace(base, '') || '/';
    const m = stripped.match(/^\/(\d{2})$/);
    const page = m ? m[1] : '00';
    socket.send(JSON.stringify({ type: 'page', page }));
  });
</script>

{@render children()}

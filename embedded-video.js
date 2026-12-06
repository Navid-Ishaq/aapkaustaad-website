(() => {
    'use strict';

    const allowed = new Set([
        'Am6MuHrGX0E',
        'VEvhnd09QI4',
        'vMa3hPan7E4'
    ]);

    let player = null;
    let previousFocus = null;

    function parseVideo(link) {
        try {
            const url = new URL(link.href);
            if (url.hostname !== 'www.youtube.com') return null;
            if (url.pathname !== '/watch') return null;

            const id = url.searchParams.get('v');
            if (!allowed.has(id)) return null;

            const start = parseInt(
                url.searchParams.get('t') || '0', 10
            ) || 0;

            return { id, start: Math.max(0, start) };
        } catch {
            return null;
        }
    }

    function openVideo(link, video) {
        if (player?.open) player.close();

        previousFocus = link;
        const dialog = document.createElement('dialog');
        player = dialog;
        dialog.className = 'an-video-dialog';

        const header = document.createElement('div');
        header.className = 'an-player-header';

        const heading = document.createElement('h2');
        heading.id = 'an-player-title';
        heading.textContent = 'AL-NOOR Academy - Video Learning';

        dialog.setAttribute('aria-labelledby', heading.id);

        const close = document.createElement('button');
        close.type = 'button';
        close.textContent = 'Close';
        close.onclick = () => dialog.close();

        header.append(heading, close);

        const iframe = document.createElement('iframe');
        const src = new URL(
            'https://www.youtube-nocookie.com/embed/' + video.id
        );

        src.searchParams.set('autoplay', '1');
        src.searchParams.set('playsinline', '1');
        src.searchParams.set('rel', '0');

        if (video.start > 0) {
            src.searchParams.set('start', String(video.start));
        }

        iframe.title = 'AL-NOOR Academy lesson';
        iframe.allow =
            'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen';

        iframe.allowFullscreen = true;
        iframe.referrerPolicy = 'strict-origin-when-cross-origin';

        const footer = document.createElement('div');
        footer.className = 'an-player-footer';

        const note = document.createElement('span');
        note.textContent =
            'AL-NOOR Academy - Learn. Understand. Practise.';

        const fallback = document.createElement('a');
        fallback.href = link.href;
        fallback.target = '_blank';
        fallback.rel = 'noopener noreferrer';
        fallback.textContent = 'Open on YouTube if unavailable';

        footer.append(note, fallback);
        dialog.append(header, iframe, footer);
        document.body.append(dialog);

        dialog.addEventListener('close', () => {
            iframe.remove();
            dialog.remove();
            if (player === dialog) player = null;
            previousFocus?.focus();
        }, { once: true });

        dialog.showModal();
        iframe.src = src.href;
        close.focus();
    }

    document.addEventListener('click', event => {
        if (event.ctrlKey || event.metaKey ||
            event.shiftKey || event.altKey) return;

        const link = event.target.closest('a[href]');
        if (!link || link.closest('.an-video-dialog')) return;

        const video = parseVideo(link);
        if (!video) return;

        if (typeof HTMLDialogElement === 'undefined') return;

        event.preventDefault();
        openVideo(link, video);
    });
})();

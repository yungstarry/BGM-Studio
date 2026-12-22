/* The interface's own line icons, drawn on a 24-unit grid. MG.icon('play') returns the SVG text. */
(function () {
  'use strict';
  const MG = (window.MG = window.MG || {});
  const fill = (d) => `<path d="${d}" fill="currentColor" stroke="none"/>`;
  const I = {
    play: fill('M7.5 4.6v14.8L19.6 12z'),
    pause: fill('M6.5 5h4v14h-4zM13.5 5h4v14h-4z'),
    prev: fill('M18.5 5.5v13L9 12zM5.5 5.5h2.4v13H5.5z'),
    next: fill('M5.5 5.5v13L15 12zM16.1 5.5h2.4v13h-2.4z'),
    loop: '<path d="M5 12V9.5A2.5 2.5 0 0 1 7.5 7H19M16 4l3 3-3 3M19 12v2.5A2.5 2.5 0 0 1 16.5 17H5M8 20l-3-3 3-3"/>',
    volume: '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11"/>',
    muted: '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9.5l5 5M20.5 9.5l-5 5"/>',
    solo: '<path d="M4.5 15v-3a7.5 7.5 0 0 1 15 0v3M4.5 14.5h3.5v5h-3.5zM16 14.5h3.5v5h-3.5z"/>',
    heart: '<path d="M12 19.5S4 14.8 4 9.2A4.2 4.2 0 0 1 12 7.3a4.2 4.2 0 0 1 8 1.9c0 5.6-8 10.3-8 10.3z"/>',
    hearted: '<path d="M12 19.5S4 14.8 4 9.2A4.2 4.2 0 0 1 12 7.3a4.2 4.2 0 0 1 8 1.9c0 5.6-8 10.3-8 10.3z" fill="currentColor"/>',
    download: '<path d="M12 4v11M7.5 10.8L12 15.3l4.5-4.5M5 19.5h14"/>',
    edit: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9M15 4.8v4.4M9 14.8v4.4"/>',
    more: fill('M4.7 10.5h3v3h-3zM10.5 10.5h3v3h-3zM16.3 10.5h3v3h-3z'),
    similar: '<path d="M4 6.5h16M4 12h9M4 17.5h6M17.5 11.5v8M13.5 15.5h8"/>',
    search: '<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    down: '<path d="M6.5 9.5L12 15l5.5-5.5"/>',
    right: '<path d="M9.5 6.5L15 12l-5.5 5.5"/>',
    left: '<path d="M14.5 6.5L9 12l5.5 5.5"/>',
    folder: '<path d="M3.5 18V6h6l2 2.5h9V18z"/>',
    link: '<path d="M10 14a3.7 3.7 0 0 0 5.3 0l3-3A3.7 3.7 0 0 0 13 5.7l-1 1M14 10a3.7 3.7 0 0 0-5.3 0l-3 3A3.7 3.7 0 0 0 11 18.3l1-1"/>',
    trash: '<path d="M4.5 7h15M9 7V4.5h6V7M6.5 7l.8 12.5h9.4L17.5 7M10.2 10.5v5.5M13.8 10.5v5.5"/>',
    share: '<path d="M12 15V4M8 7.5L12 3.5l4 4M5 12.5v7h14v-7"/>',
    video: '<path d="M3.5 6h12v12h-12zM15.5 10.5l5-3v9l-5-3z"/>',
    picture: '<path d="M4 5h16v14H4zM4 15.5l4.5-4.5 4 4 2.5-2.5 5 5"/>' + fill('M14.2 7.8h2.4v2.4h-2.4z'),
    flag: '<path d="M6 20.5v-16M6 5h11.5l-2.5 4 2.5 4H6"/>',
    take: '<path d="M4.5 9.5A8 8 0 0 1 19 8.5M19.5 4.5v4.5H15M19.5 14.5A8 8 0 0 1 5 15.5M4.5 19.5V15H9"/>',
    dice: '<path d="M4.5 4.5h15v15h-15z"/>' + fill('M8 8h2.2v2.2H8zM13.8 8H16v2.2h-2.2zM8 13.8h2.2V16H8zM13.8 13.8H16V16h-2.2zM10.9 10.9h2.2v2.2h-2.2z'),
    discover: '<path d="M4.5 4.5h6.5v6.5H4.5zM13 4.5h6.5v6.5H13zM4.5 13h6.5v6.5H4.5zM13 13h6.5v6.5H13z"/>',
    create: '<path d="M4 7h7M8 12h9M13 17h7"/>',
    library: '<path d="M5 4.5v15M9.5 4.5v15M14 5l5.5 14"/>',
    help: '<circle cx="12" cy="12" r="8"/><path d="M9.7 9.7A2.4 2.4 0 0 1 14.4 10.3c0 1.7-2.4 1.9-2.4 3.5"/>' + fill('M11.2 15.6h1.7v1.7h-1.7z'),
    keys: '<path d="M3.5 6.5h17v11h-17zM7.5 14h9"/>' + fill('M6.6 9.3h1.7V11H6.6zM10 9.3h1.7V11H10zM13.4 9.3h1.7V11h-1.7zM16.8 9.3h1.7V11h-1.7z'),
    clock: '<circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3 2"/>',
    queue: '<path d="M4 6.5h16M4 11.5h16M4 16.5h8"/>' + fill('M15 14v6l5-3z'),
    collection: '<path d="M4.5 9h15v10.5h-15zM6.5 6.2h11M8.5 3.5h7"/>',
    rename: '<path d="M4.5 19.5l.8-4L15.8 5l3.2 3.2L8.5 18.7z"/>',
    sort: '<path d="M7 5v14M3.8 15.8L7 19l3.2-3.2M13 7h7.5M13 12h5.5M13 17h3.5"/>',
    undo: '<path d="M8 5L4 9l4 4M4 9h10a5.5 5.5 0 0 1 0 11H9"/>',
    file: '<path d="M6 3.5h8l4.5 4.5v12.5H6zM13.5 4v4.5H18"/>',
    scissors: '<circle cx="6.5" cy="7" r="2.5"/><circle cx="6.5" cy="17" r="2.5"/><path d="M8.7 8.3L20 16.5M8.7 15.7L20 7.5"/>',
    reset: '<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3L4.5 9M4.5 4.5V9H9"/>',
    bolt: '<path d="M13 3.5L5.5 13.5H11l-1 7 7.5-10H12z"/>',
  };
  MG.icon = (name, cls) => `<svg class="i${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" aria-hidden="true">${I[name] || ''}</svg>`;
  /** Moving bars for "this is playing". */
  MG.bars = '<span class="bars" aria-hidden="true"><i></i><i></i><i></i></span>';
})();

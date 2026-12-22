function Icon({ paths, size = 15 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths}
    </svg>
  );
}

export const IconBoard = () => (
  <Icon
    paths={
      <>
        <rect x="3" y="3" width="4.5" height="14" rx="1" />
        <rect x="8.75" y="3" width="4.5" height="9" rx="1" />
        <rect x="14.5" y="3" width="4.5" height="6" rx="1" />
      </>
    }
  />
);

export const IconList = () => (
  <Icon
    paths={
      <>
        <line x1="3" y1="5" x2="17" y2="5" />
        <line x1="3" y1="10" x2="17" y2="10" />
        <line x1="3" y1="15" x2="17" y2="15" />
      </>
    }
  />
);

export const IconChart = () => (
  <Icon
    paths={
      <>
        <line x1="3" y1="17" x2="17" y2="17" />
        <rect x="5" y="10" width="3" height="7" />
        <rect x="9.5" y="6" width="3" height="11" />
        <rect x="14" y="12" width="3" height="5" />
      </>
    }
  />
);

export const IconGear = () => (
  <Icon
    paths={
      <>
        <circle cx="10" cy="10" r="2.6" />
        <path d="M10 3.5v1.6M10 14.9v1.6M16.5 10h-1.6M5.1 10H3.5M14.6 5.4l-1.1 1.1M6.5 13.5l-1.1 1.1M14.6 14.6l-1.1-1.1M6.5 6.5L5.4 5.4" />
      </>
    }
  />
);

export const IconFiscal = () => (
  <Icon
    paths={
      <>
        <path d="M5 2.8h10a1 1 0 0 1 1 1v13.4l-2-1.2-2 1.2-2-1.2-2 1.2-2-1.2-2 1.2V3.8a1 1 0 0 1 1-1z" />
        <path d="M7.5 7h5M7.5 10h5" />
      </>
    }
  />
);

export const IconSearch = () => (
  <Icon
    size={14}
    paths={
      <>
        <circle cx="8.5" cy="8.5" r="5" />
        <line x1="16.5" y1="16.5" x2="12.4" y2="12.4" />
      </>
    }
  />
);

export const IconDots = () => (
  <Icon
    size={14}
    paths={
      <>
        <circle cx="10" cy="4.5" r="1" />
        <circle cx="10" cy="10" r="1" />
        <circle cx="10" cy="15.5" r="1" />
      </>
    }
  />
);

export const IconChevron = () => (
  <Icon size={13} paths={<path d="M6 8l4 4 4-4" />} />
);

export const IconInbox = () => (
  <Icon
    paths={
      <>
        <path d="M3 11l2.5-6.5A1 1 0 0 1 6.4 4h7.2a1 1 0 0 1 .9.6L17 11" />
        <path d="M3 11v4a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-4h-4.2a1 1 0 0 0-.9.55l-.3.6a1 1 0 0 1-.9.55H9.3a1 1 0 0 1-.9-.55l-.3-.6a1 1 0 0 0-.9-.55H3z" />
      </>
    }
  />
);

export const IconMenu = () => (
  <Icon
    size={18}
    paths={
      <>
        <line x1="3" y1="6" x2="17" y2="6" />
        <line x1="3" y1="10.5" x2="17" y2="10.5" />
        <line x1="3" y1="15" x2="17" y2="15" />
      </>
    }
  />
);

export const IconClose = () => (
  <Icon
    size={15}
    paths={
      <>
        <line x1="5" y1="5" x2="15" y2="15" />
        <line x1="15" y1="5" x2="5" y2="15" />
      </>
    }
  />
);

export const IconArchive = () => (
  <Icon
    paths={
      <>
        <rect x="3" y="3.5" width="14" height="3.4" rx="1" />
        <path d="M4 6.9v8.6a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V6.9" />
        <line x1="8" y1="10.2" x2="12" y2="10.2" />
      </>
    }
  />
);

export const IconContent = () => (
  <Icon
    paths={
      <>
        <rect x="3" y="3.5" width="14" height="13" rx="1.6" />
        <circle cx="7.2" cy="8" r="1.4" />
        <path d="M4.2 15l4-4.2a1 1 0 0 1 1.4 0l1.6 1.6 2.3-2.6a1 1 0 0 1 1.5 0l1.8 2.1" />
      </>
    }
  />
);

export const IconPlay = () => (
  <Icon paths={<path d="M6.5 4.5l9 5.5-9 5.5v-11z" />} />
);

export const IconChevronLeft = () => (
  <Icon size={18} paths={<path d="M12.5 5l-5 5 5 5" />} />
);

export const IconChevronRight = () => (
  <Icon size={18} paths={<path d="M7.5 5l5 5-5 5" />} />
);

export const IconAt = () => (
  <svg width="15" height="15" viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <text x="10" y="14.3" textAnchor="middle" fontSize="13" fontWeight="700" fill="currentColor" fontFamily="inherit">@</text>
  </svg>
);

export const IconSun = () => (
  <Icon
    size={14}
    paths={
      <>
        <circle cx="10" cy="10" r="3.4" />
        <line x1="10" y1="2" x2="10" y2="4.1" />
        <line x1="10" y1="15.9" x2="10" y2="18" />
        <line x1="2" y1="10" x2="4.1" y2="10" />
        <line x1="15.9" y1="10" x2="18" y2="10" />
        <line x1="4.5" y1="4.5" x2="6" y2="6" />
        <line x1="14" y1="14" x2="15.5" y2="15.5" />
        <line x1="15.5" y1="4.5" x2="14" y2="6" />
        <line x1="6" y1="14" x2="4.5" y2="15.5" />
      </>
    }
  />
);

export const IconMoon = () => (
  <Icon size={14} paths={<path d="M16.5 12.5a7 7 0 0 1-9-9 7 7 0 1 0 9 9z" />} />
);

export const IconSignOut = () => (
  <Icon
    size={13}
    paths={
      <>
        <path d="M8 4H4.5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1H8" />
        <path d="M13 14l4-4-4-4" />
        <line x1="17" y1="10" x2="7.5" y2="10" />
      </>
    }
  />
);


export const IconChecklist = () => (
  <Icon
    paths={
      <>
        <rect x="3" y="3.2" width="5.6" height="5.6" rx="1.2" />
        <path d="M4.4 6l1 1.2 1.8-2.2" />
        <path d="M11 6h5.6" />
        <rect x="3" y="11.8" width="5.6" height="5.6" rx="1.2" />
        <path d="M11 14.6h5.6" />
      </>
    }
  />
);


export const IconCamera = () => (
  <Icon
    size={13}
    paths={
      <>
        <path d="M3 7.2a1 1 0 0 1 1-1h1.3l.8-1.3a1 1 0 0 1 .85-.5h3.9a1 1 0 0 1 .85.5l.8 1.3H14a1 1 0 0 1 1 1V15a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V7.2z" />
        <circle cx="9" cy="11" r="2.6" />
      </>
    }
  />
);

// paleta de design — usada na Mesa de Design (item do menu lateral)
export const IconPalette = () => (
  <Icon
    paths={
      <>
        <path d="M10 2.5a7.5 7.5 0 1 0 0 15c1 0 1.7-.8 1.7-1.7 0-.45-.17-.86-.46-1.16-.3-.3-.47-.7-.47-1.14 0-.9.72-1.6 1.6-1.6h1.6c1.68 0 3.05-1.37 3.05-3.05A6.9 6.9 0 0 0 10 2.5z" />
        <circle cx="6.1" cy="8" r="1" fill="currentColor" stroke="none" />
        <circle cx="9.4" cy="5.6" r="1" fill="currentColor" stroke="none" />
        <circle cx="13" cy="7" r="1" fill="currentColor" stroke="none" />
        <circle cx="7" cy="11.8" r="1" fill="currentColor" stroke="none" />
      </>
    }
  />
);

export function Sprite() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
      <defs>
        <clipPath id="cp"><rect x="-10" y="5" width="140" height="100" /></clipPath>
      </defs>
      <symbol id="wm" viewBox="0 0 694 110">
        <g fill="none" strokeWidth="24" strokeLinejoin="miter" strokeMiterlimit="6">
          <g style={{ stroke: 'var(--c1)' }}>
            <path d="M12 5V67A26 26 0 0 0 64 67V35M64 67A26 26 0 0 0 116 67V5" />
            <path transform="translate(152 0)" d="M12 105V43A26 26 0 0 1 38 17H66A26 26 0 0 1 92 43V105M12 70H92" />
            <g transform="translate(278 0)" clipPath="url(#cp)"><path d="M12 105V5L92 105V5" /></g>
          </g>
          <g style={{ stroke: 'var(--c2)' }}>
            <path transform="translate(404 0)" d="M0 17H110M55 17V105" />
            <path transform="translate(536 0)" d="M13 5V105" />
            <g transform="translate(584 0)" clipPath="url(#cp)"><path d="M13 5V105M98 3L28 56M40 48L102 107" /></g>
          </g>
        </g>
      </symbol>
    </svg>
  );
}

export function NetBackground() {
  return (
    <svg className="net" aria-hidden="true" viewBox="0 0 800 600" preserveAspectRatio="xMidYMid slice" fill="none" stroke="var(--net)" strokeWidth="1">
      <path d="M0 70L110 30L200 100L330 20L470 80M110 30L80 170L200 100L240 240L80 170M470 80L520 200L650 150L800 230M520 200L400 320M650 150L690 330L800 230M80 170L30 310L190 390L400 320L560 410L690 330M190 390L140 540M560 410L650 570M400 320L420 480L560 410M0 480L90 440L140 540L40 600" />
      <g fill="var(--net)" stroke="none">
        <circle cx="110" cy="30" r="3" /><circle cx="200" cy="100" r="4" /><circle cx="330" cy="20" r="3" />
        <circle cx="470" cy="80" r="4" /><circle cx="80" cy="170" r="4" /><circle cx="240" cy="240" r="3" />
        <circle cx="520" cy="200" r="4" /><circle cx="650" cy="150" r="3" /><circle cx="400" cy="320" r="4" />
        <circle cx="690" cy="330" r="3" /><circle cx="190" cy="390" r="4" /><circle cx="560" cy="410" r="3" />
        <circle cx="140" cy="540" r="4" /><circle cx="420" cy="480" r="3" />
      </g>
    </svg>
  );
}
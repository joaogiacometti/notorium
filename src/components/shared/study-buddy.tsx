/** Decorative illustrations. Meaning and actions always live in adjacent text. */
function Chick({ happy = false }: Readonly<{ happy?: boolean }>) {
  return (
    <g
      stroke="var(--paper-ink)"
      strokeWidth="4.5"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <path
        fill="var(--sunshine)"
        d="M-16-59Q-41-86-26-87Q-16-88-5-73Q-8-100 6-95Q15-91 8-74Q29-86 28-74L20-60C65-51 78-18 78 14C94 74 48 91 0 90C-49 91-92 72-79 15C-79-23-61-52-16-59Z"
      />
      <path
        stroke="none"
        fill="var(--honey)"
        d="M-78 22C-77 63-40 68 0 67Q75 68 77 6C91 62 55 87 0 87Q-92 88-78 22"
      />
      <path
        fill="none"
        stroke="var(--paper)"
        strokeWidth="7"
        d="M-54-25Q-49-34-36-39"
      />
      <g fill="var(--petal)" stroke="none">
        <ellipse cx="-54" cy="24" rx="12" ry="7" />
        <ellipse cx="54" cy="24" rx="12" ry="7" />
      </g>
      <path
        fill="var(--honey)"
        strokeWidth="3.5"
        d="M-13 17Q0 5 13 17Q14 23 0 27Q-14 23-13 17Z"
      />
      {happy ? (
        <path
          fill="none"
          strokeWidth="6"
          d="M-42 6Q-34-9-26 6M26 6Q34-9 42 6"
        />
      ) : (
        <>
          <g fill="var(--paper-ink)" stroke="none">
            <ellipse cx="-31" cy="6" rx="5.5" ry="9" />
            <ellipse cx="31" cy="6" rx="5.5" ry="9" />
          </g>
          <g fill="none" strokeWidth="4">
            <circle cx="-34" cy="4" r="23" />
            <circle cx="34" cy="4" r="23" />
            <path d="M-11 2Q0-5 11 2M-57-2L-76-8M57-2L76-8" />
          </g>
        </>
      )}
    </g>
  );
}

export function NotoriumMark({ className }: Readonly<{ className?: string }>) {
  return (
    <svg aria-hidden viewBox="-90 -103 180 202" className={className}>
      <Chick />
    </svg>
  );
}

function OpenBook() {
  return (
    <g
      stroke="var(--paper-ink)"
      strokeWidth="4"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <path
        fill="var(--paper)"
        d="M-89 36Q-43 20 0 49Q45 21 89 36L82 96H-82Z"
      />
      <path
        fill="var(--iris)"
        d="M-97 42Q-49 34 0 55Q49 34 97 42L85 111Q37 105 0 123Q-37 105-85 111Z"
      />
      <path fill="none" d="M0 55V121" />
      <path
        fill="var(--leaf)"
        strokeWidth="3"
        d="M-60 41V72L-51 65L-42 74V43Z"
      />
      <path
        stroke="none"
        fill="var(--paper)"
        d="M44 60Q46 74 60 76Q47 78 44 92Q41 78 28 76Q41 74 44 60Z"
      />
      <path
        fill="var(--sunshine)"
        d="M-94 57C-72 62-65 91-87 91C-118 91-117 50-94 57ZM94 57C72 62 65 91 87 91C118 91 117 50 94 57Z"
      />
    </g>
  );
}

function Confetti() {
  return (
    <g
      fill="var(--sunshine)"
      stroke="var(--paper-ink)"
      strokeWidth="3"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <path d="M-125-75L-119-58L-102-53L-119-48L-125-31L-130-48L-147-53L-131-58Z" />
      <path d="M137 4L142 18L156 22L142 27L137 41L132 27L118 22L132 18Z" />
      <path
        fill="var(--petal)"
        d="M86-55C59-68 77-96 91-77C111-89 118-59 86-55Z"
      />
      <path
        d="M-109 23L-134 11M-111 36L-127 39M109-17L131-36M121-9L142-14"
        stroke="var(--sky)"
        strokeWidth="6"
      />
      <circle cx="-91" cy="-94" r="5" stroke="none" fill="var(--petal)" />
      <circle cx="60" cy="-105" r="4" stroke="none" fill="var(--sky)" />
      <circle cx="-151" cy="65" r="5" stroke="none" fill="var(--leaf)" />
    </g>
  );
}

export function StudyBuddy({
  celebrate = false,
  className,
}: Readonly<{ celebrate?: boolean; className?: string }>) {
  return (
    <svg aria-hidden viewBox="-175 -120 350 267" className={className}>
      <ellipse
        cy={celebrate ? 111 : 118}
        rx="118"
        ry="17"
        fill="var(--sky)"
        opacity=".23"
      />
      <g className={celebrate ? "buddy-stars" : undefined}>
        <Confetti />
      </g>
      <g
        className={celebrate ? "buddy-cheer" : undefined}
        stroke="var(--paper-ink)"
        strokeWidth="4"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        <path
          fill="var(--honey)"
          d="M-48 74Q-68 86-64 100Q-40 113-20 89L-20 63M48 74Q68 86 64 100Q40 113 20 89L20 63"
        />
        <Chick happy={celebrate} />
        {celebrate ? (
          <>
            <path
              stroke="none"
              fill="var(--paper)"
              d="M-49 79C-49 25 49 25 49 79Q0 96-49 79"
            />
            <path
              fill="var(--sunshine)"
              d="M-71 41C-114 39-127-14-103-8L-74 5M71 41C114 39 127-14 103-8L74 5"
            />
          </>
        ) : (
          <OpenBook />
        )}
      </g>
    </svg>
  );
}

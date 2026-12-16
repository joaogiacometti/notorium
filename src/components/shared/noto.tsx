/** Noto reading. The gaps around the leg and tail show the surrounding surface. */
const BODY =
  "M298 0L264 55C290 79 296 119 277 142Q269 150 267 175C234 187 212 173 194 142C180 165 205 184 187 233C178 257 177 267 176 291L168 291L172 305L157 305L180 382L145 382C150 294 159 207 103 218Q59 226 37 319C54 253 92 212 120 230C150 248 142 306 139 382L97 379Q177 405 284 397C350 391 351 349 304 369Q356 318 374 366C396 435 266 465 156 454C39 443 -16 369 5 271C17 182 80 150 123 89C145 60 155 47 200 30Q244 1 298 0Z";
const EAR = "M266 54L275 43Q303 35 333 34L288 86Q282 68 266 54Z";
const BOOK_COVER =
  "M165 326Q225 324 278 359Q317 315 387 306L364 351Q319 326 283 382L186 382Z";
/** Fills the leg and tail gaps, which blur into smudges at mark sizes. */
const GAP_FILLS =
  "M37 319C54 253 92 212 120 230C150 248 142 306 139 382L145 382C150 294 159 207 103 218Q59 226 37 319ZM97 379L139 382L186 382L283 382L284 397Q177 405 97 379ZM157 305L180 382L186 382L165 326Z";

function ReadingCat({
  happy = false,
  simple = false,
}: Readonly<{ happy?: boolean; simple?: boolean }>) {
  return (
    <>
      <g fill="var(--noto-fur)">
        <path d={BODY} />
        <path d={EAR} />
        <path d={BOOK_COVER} />
        {simple && (
          // The stroke covers the seam that antialiasing leaves along each fill.
          <path stroke="var(--noto-fur)" strokeWidth="12" d={GAP_FILLS} />
        )}
      </g>
      {happy ? (
        <path
          fill="none"
          stroke="var(--noto-eye)"
          strokeWidth="9"
          strokeLinecap="round"
          d="M238 124Q256 112 258 142"
        />
      ) : (
        <path
          fill="var(--noto-eye)"
          d="M241 111C254 126 261 132 257 148C253 142 243 140 242 129Z"
        />
      )}
      <path
        fill="var(--paper)"
        d="M165 320L184 321L178 306L199 307L190 272Q251 275 275 325Q301 274 366 257L363 272L380 268L374 290L389 284L384 304Q315 310 278 353Q225 319 160 320Z"
      />
    </>
  );
}

export function NotoMark({ className }: Readonly<{ className?: string }>) {
  return (
    <svg aria-hidden viewBox="-40 -6 470 470" className={className}>
      <ReadingCat simple />
    </svg>
  );
}

export function Noto({
  celebrate = false,
  className,
}: Readonly<{ celebrate?: boolean; className?: string }>) {
  return (
    <svg aria-hidden viewBox="-155 -38 700 534" className={className}>
      {celebrate && (
        <g className="noto-stars" fill="var(--honey)">
          <path d="M35 54Q40 94 74 98Q40 102 35 142Q30 102 -4 98Q30 94 35 54Z" />
          <path d="M446 145Q451 192 490 197Q451 202 446 249Q441 202 402 197Q441 192 446 145Z" />
          <path
            fill="var(--sky)"
            d="M396 51L403 73L424 80L403 87L396 109L389 87L368 80L389 73ZM-61 223L-53 248L-30 256L-53 264L-61 289L-69 264L-92 256L-69 248Z"
          />
        </g>
      )}
      <g className={celebrate ? "noto-cheer" : undefined}>
        <ReadingCat happy={celebrate} />
      </g>
    </svg>
  );
}

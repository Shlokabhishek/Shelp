interface Props {
  size?: number
  color?: string
}

export function FlowerLotusIcon({ size = 24, color = 'currentColor' }: Props) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 256 256"
      fill="none"
      stroke={color}
      strokeWidth="18"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{ flexShrink: 0 }}
    >
      <path d="M128,192c40-26.44,40-89.56,0-136C88,102.44,88,165.56,128,192Z" />
      <path d="M100.78,100.76C90.51,83.48,74.16,71.26,56,64c-11.22,42.33,5.08,95.44,72,128" />
      <path d="M155.22,100.76C165.49,83.48,181.84,71.26,200,64c11.22,42.33-5.08,95.44-72,128" />
      <path d="M51.14,108.53C38.49,108.66,27.09,112.11,16,120c11.15,43.25,48.3,72,112,72" />
      <path d="M204.86,108.53C217.51,108.66,228.91,112.11,240,120c-11.15,43.25-48.3,72-112,72" />
    </svg>
  )
}

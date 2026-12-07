// The shop's logo as a small square (used instead of an icon in headers, footers and login screens)
export default function BrandMark({ size = 36, className = '' }) {
  return (
    <img
      src="/icons/icon-192.png"
      alt=""
      width={size}
      height={size}
      draggable="false"
      style={{ width: size, height: size }}
      className={`rounded-xl bg-white shrink-0 object-cover ${className}`}
    />
  )
}

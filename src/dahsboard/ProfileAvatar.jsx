export function GeneratedAvatar({ name, ...svgProps }) {
  const seed = Array.from(name).reduce((value, character) => (
    ((value * 31) + character.charCodeAt(0)) >>> 0
  ), 7);
  const hue = seed % 360;
  const skinTone = ['#f2c9a5', '#d99b72', '#b87555', '#8e5a43'][seed % 4];
  const hairstyles = [
    'M17 29c-2-13 4-21 15-21s17 8 15 21l-5-7c-6 2-14 0-20-5z',
    'M16 31c-3-14 3-23 16-23 10 0 16 7 15 19l-5-4c-4-7-15-7-21-1l-1 9z',
    'M17 28c0-12 5-20 15-20 11 0 16 8 15 20-4-4-6-10-6-14-6 6-14 9-24 9z',
  ];

  return (
    <svg viewBox="0 0 64 64" {...svgProps}>
      <rect width="64" height="64" rx="32" fill={`hsl(${hue} 52% 88%)`} />
      <path d="M7 64c2-15 11-22 25-22s23 7 25 22" fill={`hsl(${(hue + 145) % 360} 34% 43%)`} />
      <path d="M27 39h10v9H27z" fill={skinTone} />
      <ellipse cx="32" cy="29" rx="14" ry="17" fill={skinTone} />
      <path d={hairstyles[seed % hairstyles.length]} fill={`hsl(${(hue + 22) % 360} 25% 22%)`} />
      <circle cx="27" cy="31" r="1" fill="#382a26" />
      <circle cx="37" cy="31" r="1" fill="#382a26" />
      <path d="M29 37q3 2 6 0" fill="none" stroke="#8e5147" strokeLinecap="round" />
    </svg>
  );
}

function AvatarImage({ imageSrc, name }) {
  if (imageSrc) {
    return <img className="profile-avatar-image" src={imageSrc} alt="" />;
  }

  return <GeneratedAvatar name={name} aria-hidden="true" />;
}

function ProfileAvatar({
  className,
  onClick,
  imageSrc,
  name = 'Esther Howard',
  ariaLabel = 'Open profile',
  showEditOverlay = false,
}) {
  if (!onClick) {
    return (
      <div className={className} role="img" aria-label={name}>
        <AvatarImage imageSrc={imageSrc} name={name} />
      </div>
    );
  }

  return (
    <button
      className={`profile-avatar-button ${className}`}
      type="button"
      aria-label={ariaLabel}
      onClick={onClick}
    >
      <AvatarImage imageSrc={imageSrc} name={name} />
      {showEditOverlay && (
        <span className="profile-avatar-edit-overlay" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <path d="M4 8h3l1.5-2h7L17 8h3v11H4z" />
            <circle cx="12" cy="13" r="3.5" />
          </svg>
        </span>
      )}
    </button>
  );
}

export default ProfileAvatar;

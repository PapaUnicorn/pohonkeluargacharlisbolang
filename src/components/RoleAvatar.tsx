import type { RoleIconType } from '../types/family';

interface RoleAvatarProps {
  role: RoleIconType;
  isDeceased?: boolean;
  size?: number;
  className?: string;
}

interface Palette {
  bg: string;
  ring: string;
  hair: string;
  skin: string;
  outfit: string;
  accent: string;
  stroke: string;
}

export function getAvatarPalette(role: RoleIconType, isDeceased: boolean): Palette {
  if (isDeceased) {
    return {
      bg: '#EAE6DF',
      ring: '#C2BBB0',
      hair: '#6B655E',
      skin: '#E2DCD4',
      outfit: '#57524C',
      accent: '#8D857B',
      stroke: '#3F3B37',
    };
  }
  switch (role) {
    case 'kakek':
      return {
        bg: '#EFE9DE',
        ring: '#C8B9A0',
        hair: '#B8B2A8',
        skin: '#E8CBB0',
        outfit: '#5A4A3A',
        accent: '#8C6239',
        stroke: '#2F261F',
      };
    case 'nenek':
      return {
        bg: '#F2EAE4',
        ring: '#D1B9A8',
        hair: '#C4BEB5',
        skin: '#EBD0B8',
        outfit: '#7A4F47',
        accent: '#A9786E',
        stroke: '#352623',
      };
    case 'ayah':
      return {
        bg: '#E7EFEA',
        ring: '#ABC1B6',
        hair: '#2E2925',
        skin: '#E3BF9E',
        outfit: '#1B4D3E',
        accent: '#3F7363',
        stroke: '#182420',
      };
    case 'ibu':
      return {
        bg: '#F2EBE6',
        ring: '#D4B8A4',
        hair: '#352924',
        skin: '#EBC8AC',
        outfit: '#8C5230',
        accent: '#B87C56',
        stroke: '#2C201A',
      };
    case 'remaja_putra':
      return {
        bg: '#E6ECEF',
        ring: '#AEBEC7',
        hair: '#2B2D30',
        skin: '#E6C2A3',
        outfit: '#345363',
        accent: '#5C8296',
        stroke: '#1C282E',
      };
    case 'remaja_putri':
      return {
        bg: '#F3ECEE',
        ring: '#D4BDC3',
        hair: '#3A2B2B',
        skin: '#EED0B8',
        outfit: '#7D4E5A',
        accent: '#B37B89',
        stroke: '#2F1F23',
      };
    case 'bayi':
      return {
        bg: '#F4F0E4',
        ring: '#D8CEAF',
        hair: '#5E4937',
        skin: '#F2D6BD',
        outfit: '#B89B5E',
        accent: '#D6BF89',
        stroke: '#362D20',
      };
  }
}

/**
 * Generates raw SVG markup string for a role avatar so both React UI and Canvas PDF export share the exact same crisp artwork.
 */
export function buildRoleAvatarSvgString(role: RoleIconType, isDeceased = false, size = 56): string {
  const p = getAvatarPalette(role, isDeceased);
  let inner = '';

  if (role === 'kakek') {
    inner = `
      <path d="M12 52c0-10 7.5-15 16-15s16 5 16 15" fill="${p.outfit}" stroke="${p.stroke}" stroke-width="1.5"/>
      <path d="M23 37l5 7 5-7" fill="${p.bg}" stroke="${p.stroke}" stroke-width="1.2" stroke-linejoin="round"/>
      <path d="M28 44v8" stroke="${p.accent}" stroke-width="1.6"/>
      <circle cx="28" cy="24" r="10.5" fill="${p.skin}" stroke="${p.stroke}" stroke-width="1.5"/>
      <path d="M17.5 23c-1-6 4-10.5 10.5-10.5S39.5 17 38.5 23c-2-2.5-3.5-4.5-3.5-4.5s-3 3-7 3-7-3-7-3-1.5 2-3.5 4.5z" fill="${p.hair}" stroke="${p.stroke}" stroke-width="1.3"/>
      <path d="M16.8 24.5h1.5v3h-1.5zM37.7 24.5h1.5v3h-1.5z" fill="${p.hair}"/>
      <circle cx="24" cy="24.5" r="3" fill="none" stroke="${p.stroke}" stroke-width="1.2"/>
      <circle cx="32" cy="24.5" r="3" fill="none" stroke="${p.stroke}" stroke-width="1.2"/>
      <path d="M27 24.5h2" stroke="${p.stroke}" stroke-width="1.2"/>
      <circle cx="24" cy="24.5" r="1" fill="${p.stroke}"/>
      <circle cx="32" cy="24.5" r="1" fill="${p.stroke}"/>
      <path d="M22.5 29.2c2-1.6 9-1.6 11 0-1.6 1.2-3.5 1-5.5.4-2 .6-3.9.8-5.5-.4z" fill="${p.hair}" stroke="${p.stroke}" stroke-width="0.9"/>
      <path d="M25.5 31.6c1.5.9 3.5.9 5 0" fill="none" stroke="${p.stroke}" stroke-width="1.2" stroke-linecap="round"/>
    `;
  } else if (role === 'nenek') {
    inner = `
      <circle cx="28" cy="11.5" r="5" fill="${p.hair}" stroke="${p.stroke}" stroke-width="1.4"/>
      <path d="M12 52c0-10 7.5-15 16-15s16 5 16 15" fill="${p.outfit}" stroke="${p.stroke}" stroke-width="1.5"/>
      <path d="M21 38.5c2 3.5 12 3.5 14 0" fill="none" stroke="${p.bg}" stroke-width="1.8" stroke-dasharray="2.4 2.2" stroke-linecap="round"/>
      <path d="M17 24c0-7 5-11 11-11s11 4 11 11v4c0 2-1.5 3-3 3h-16c-1.5 0-3-1-3-3v-4z" fill="${p.hair}" stroke="${p.stroke}" stroke-width="1.4"/>
      <circle cx="28" cy="25" r="10" fill="${p.skin}" stroke="${p.stroke}" stroke-width="1.5"/>
      <path d="M18 22c3-4.5 17-4.5 20 0-2-6.5-18-6.5-20 0z" fill="${p.hair}" stroke="${p.stroke}" stroke-width="1.2"/>
      <circle cx="24" cy="25.5" r="2.8" fill="none" stroke="${p.stroke}" stroke-width="1.2"/>
      <circle cx="32" cy="25.5" r="2.8" fill="none" stroke="${p.stroke}" stroke-width="1.2"/>
      <path d="M26.8 25.5h2.4" stroke="${p.stroke}" stroke-width="1.2"/>
      <circle cx="24" cy="25.5" r="1" fill="${p.stroke}"/>
      <circle cx="32" cy="25.5" r="1" fill="${p.stroke}"/>
      <path d="M24.8 30.8c1.8 1.5 4.6 1.5 6.4 0" fill="none" stroke="${p.stroke}" stroke-width="1.25" stroke-linecap="round"/>
    `;
  } else if (role === 'ayah') {
    inner = `
      <path d="M11 52c0-10.5 7.5-15.5 17-15.5S45 41.5 45 52" fill="${p.outfit}" stroke="${p.stroke}" stroke-width="1.5"/>
      <path d="M22.5 36.8l5.5 6 5.5-6" fill="${p.bg}" stroke="${p.stroke}" stroke-width="1.2" stroke-linejoin="round"/>
      <rect x="25.2" y="33.5" width="5.6" height="4.5" rx="1.5" fill="${p.skin}"/>
      <circle cx="28" cy="24" r="10.2" fill="${p.skin}" stroke="${p.stroke}" stroke-width="1.5"/>
      <path d="M17.8 23.5c-1-6.5 3.8-12 11.2-11.5 6.2.4 10.2 4.8 9.2 11.5-1.5-3.2-4.2-5.2-8.2-5.8-4.5-.6-9 .8-12.2 5.8z" fill="${p.hair}" stroke="${p.stroke}" stroke-width="1.3"/>
      <circle cx="24.2" cy="24.8" r="1.15" fill="${p.stroke}"/>
      <circle cx="31.8" cy="24.8" r="1.15" fill="${p.stroke}"/>
      <path d="M22.5 22.3c1.2-.8 2.5-.8 3.5-.2M30 22.1c1-.6 2.3-.6 3.5.2" fill="none" stroke="${p.stroke}" stroke-width="1.2" stroke-linecap="round"/>
      <path d="M25 29.5c1.8 1.4 4.2 1.4 6 0" fill="none" stroke="${p.stroke}" stroke-width="1.3" stroke-linecap="round"/>
    `;
  } else if (role === 'ibu') {
    inner = `
      <path d="M16 24c0-7.5 5-12 12-12s12 4.5 12 12v13c0 2.5-1.8 4-4 4H20c-2.2 0-4-1.5-4-4V24z" fill="${p.hair}" stroke="${p.stroke}" stroke-width="1.4"/>
      <path d="M12 52c0-10 7.2-15 16-15s16 5 16 15" fill="${p.outfit}" stroke="${p.stroke}" stroke-width="1.5"/>
      <path d="M22 37.5c2 3 10 3 12 0" fill="${p.bg}" stroke="${p.stroke}" stroke-width="1.2"/>
      <circle cx="28" cy="24.5" r="9.8" fill="${p.skin}" stroke="${p.stroke}" stroke-width="1.5"/>
      <path d="M18.3 22.8c2.2-5 10.5-6.2 19.4-1.2-.8-5.5-5.5-8.6-10-8.4-5.2.2-8.8 3.8-9.4 9.6z" fill="${p.hair}" stroke="${p.stroke}" stroke-width="1.2"/>
      <circle cx="24.3" cy="25" r="1.15" fill="${p.stroke}"/>
      <circle cx="31.7" cy="25" r="1.15" fill="${p.stroke}"/>
      <path d="M24.8 29.7c1.8 1.5 4.6 1.5 6.4 0" fill="none" stroke="${p.stroke}" stroke-width="1.3" stroke-linecap="round"/>
      <circle cx="17.8" cy="27.2" r="1.3" fill="${p.accent}"/>
      <circle cx="38.2" cy="27.2" r="1.3" fill="${p.accent}"/>
    `;
  } else if (role === 'remaja_putra') {
    inner = `
      <path d="M13 52c0-9.5 6.8-14 15-14s15 4.5 15 14" fill="${p.outfit}" stroke="${p.stroke}" stroke-width="1.5"/>
      <path d="M23.5 38.2c2.5 2.5 6.5 2.5 9 0" fill="none" stroke="${p.bg}" stroke-width="2" stroke-linecap="round"/>
      <circle cx="28" cy="25" r="9.8" fill="${p.skin}" stroke="${p.stroke}" stroke-width="1.5"/>
      <path d="M18 24c-1-6 3.5-11.5 10-11.5 5.2 0 9.6 3.2 10.2 8.2-1.8-1.5-3.2-2-4.8-1.5-1.6-2.2-4-3.2-6.4-2.5-2.5-1.2-5-.6-6.2 1.8-1 1-2.2 2.5-2.8 5.5z" fill="${p.hair}" stroke="${p.stroke}" stroke-width="1.3" stroke-linejoin="round"/>
      <circle cx="24.5" cy="25.5" r="1.15" fill="${p.stroke}"/>
      <circle cx="31.5" cy="25.5" r="1.15" fill="${p.stroke}"/>
      <path d="M24.6 29.8c1.9 1.6 4.9 1.6 6.8 0" fill="none" stroke="${p.stroke}" stroke-width="1.3" stroke-linecap="round"/>
    `;
  } else if (role === 'remaja_putri') {
    inner = `
      <path d="M35 18c4.5 1.5 6.8 6.5 5.2 12.8-.6 2.5-2.2 4.2-3.8 4.2 1-4.5.4-10.5-1.4-17z" fill="${p.hair}" stroke="${p.stroke}" stroke-width="1.3" stroke-linejoin="round"/>
      <path d="M13.5 52c0-9.5 6.5-14 14.5-14s14.5 4.5 14.5 14" fill="${p.outfit}" stroke="${p.stroke}" stroke-width="1.5"/>
      <path d="M23.5 38c2 2.5 7 2.5 9 0" fill="${p.bg}" stroke="${p.stroke}" stroke-width="1.2"/>
      <circle cx="28" cy="25" r="9.6" fill="${p.skin}" stroke="${p.stroke}" stroke-width="1.5"/>
      <path d="M18.4 23.5c.8-6 5.2-10 10.6-10 4.5 0 8.2 3 8.8 8.2-3.2-2.6-6.5-3.4-9.8-2.8-3.6.6-6.6 2.1-9.6 4.6z" fill="${p.hair}" stroke="${p.stroke}" stroke-width="1.3"/>
      <circle cx="35.6" cy="18.2" r="2.1" fill="${p.accent}" stroke="${p.stroke}" stroke-width="1"/>
      <circle cx="24.5" cy="25.6" r="1.15" fill="${p.stroke}"/>
      <circle cx="31.5" cy="25.6" r="1.15" fill="${p.stroke}"/>
      <path d="M24.8 29.8c1.8 1.6 4.6 1.6 6.4 0" fill="none" stroke="${p.stroke}" stroke-width="1.3" stroke-linecap="round"/>
    `;
  } else {
    // bayi
    inner = `
      <path d="M16 52c0-9 5.2-14.5 12-14.5S40 43 40 52" fill="${p.outfit}" stroke="${p.stroke}" stroke-width="1.5"/>
      <path d="M20 42c4 3 12 3 16 0" fill="none" stroke="${p.accent}" stroke-width="1.6" stroke-linecap="round"/>
      <circle cx="28" cy="27.5" r="10.8" fill="${p.skin}" stroke="${p.stroke}" stroke-width="1.5"/>
      <path d="M27.5 16.8c-1-3 2.5-4.5 4.2-2.4 1.2 1.5-.8 3.2-2 2.4" fill="none" stroke="${p.hair}" stroke-width="1.8" stroke-linecap="round"/>
      <circle cx="24" cy="27.8" r="1.3" fill="${p.stroke}"/>
      <circle cx="32" cy="27.8" r="1.3" fill="${p.stroke}"/>
      <circle cx="21.5" cy="30.2" r="1.6" fill="#E39D8E" opacity="0.5"/>
      <circle cx="34.5" cy="30.2" r="1.6" fill="#E39D8E" opacity="0.5"/>
      <path d="M25 32.2c1.8 1.6 4.2 1.6 6 0" fill="none" stroke="${p.stroke}" stroke-width="1.3" stroke-linecap="round"/>
    `;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 56 56">
    <defs>
      <clipPath id="c_${role}_${isDeceased ? 'd' : 'a'}">
        <circle cx="28" cy="28" r="25.5" />
      </clipPath>
    </defs>
    <circle cx="28" cy="28" r="26.5" fill="${p.bg}" stroke="${p.ring}" stroke-width="1.5" />
    <g clip-path="url(#c_${role}_${isDeceased ? 'd' : 'a'})">
      ${inner}
    </g>
  </svg>`;
}

export function RoleAvatar({ role, isDeceased = false, size = 48, className = '' }: RoleAvatarProps) {
  const p = getAvatarPalette(role, isDeceased);
  const clipId = `avatar-clip-${role}-${isDeceased ? 'd' : 'a'}-${size}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 56 56"
      className={`shrink-0 block ${className}`}
      aria-hidden="true"
    >
      <defs>
        <clipPath id={clipId}>
          <circle cx="28" cy="28" r="25.5" />
        </clipPath>
      </defs>
      <circle cx="28" cy="28" r="26.5" fill={p.bg} stroke={p.ring} strokeWidth="1.5" />
      <g clipPath={`url(#${clipId})`}>
        {role === 'kakek' && (
          <>
            <path d="M12 52c0-10 7.5-15 16-15s16 5 16 15" fill={p.outfit} stroke={p.stroke} strokeWidth="1.5" />
            <path d="M23 37l5 7 5-7" fill={p.bg} stroke={p.stroke} strokeWidth="1.2" strokeLinejoin="round" />
            <path d="M28 44v8" stroke={p.accent} strokeWidth="1.6" />
            <circle cx="28" cy="24" r="10.5" fill={p.skin} stroke={p.stroke} strokeWidth="1.5" />
            <path d="M17.5 23c-1-6 4-10.5 10.5-10.5S39.5 17 38.5 23c-2-2.5-3.5-4.5-3.5-4.5s-3 3-7 3-7-3-7-3-1.5 2-3.5 4.5z" fill={p.hair} stroke={p.stroke} strokeWidth="1.3" />
            <path d="M16.8 24.5h1.5v3h-1.5zM37.7 24.5h1.5v3h-1.5z" fill={p.hair} />
            <circle cx="24" cy="24.5" r="3" fill="none" stroke={p.stroke} strokeWidth="1.2" />
            <circle cx="32" cy="24.5" r="3" fill="none" stroke={p.stroke} strokeWidth="1.2" />
            <path d="M27 24.5h2" stroke={p.stroke} strokeWidth="1.2" />
            <circle cx="24" cy="24.5" r="1" fill={p.stroke} />
            <circle cx="32" cy="24.5" r="1" fill={p.stroke} />
            <path d="M22.5 29.2c2-1.6 9-1.6 11 0-1.6 1.2-3.5 1-5.5.4-2 .6-3.9.8-5.5-.4z" fill={p.hair} stroke={p.stroke} strokeWidth="0.9" />
            <path d="M25.5 31.6c1.5.9 3.5.9 5 0" fill="none" stroke={p.stroke} strokeWidth="1.2" strokeLinecap="round" />
          </>
        )}
        {role === 'nenek' && (
          <>
            <circle cx="28" cy="11.5" r="5" fill={p.hair} stroke={p.stroke} strokeWidth="1.4" />
            <path d="M12 52c0-10 7.5-15 16-15s16 5 16 15" fill={p.outfit} stroke={p.stroke} strokeWidth="1.5" />
            <path d="M21 38.5c2 3.5 12 3.5 14 0" fill="none" stroke={p.bg} strokeWidth="1.8" strokeDasharray="2.4 2.2" strokeLinecap="round" />
            <path d="M17 24c0-7 5-11 11-11s11 4 11 11v4c0 2-1.5 3-3 3H20c-1.5 0-3-1-3-3v-4z" fill={p.hair} stroke={p.stroke} strokeWidth="1.4" />
            <circle cx="28" cy="25" r="10" fill={p.skin} stroke={p.stroke} strokeWidth="1.5" />
            <path d="M18 22c3-4.5 17-4.5 20 0-2-6.5-18-6.5-20 0z" fill={p.hair} stroke={p.stroke} strokeWidth="1.2" />
            <circle cx="24" cy="25.5" r="2.8" fill="none" stroke={p.stroke} strokeWidth="1.2" />
            <circle cx="32" cy="25.5" r="2.8" fill="none" stroke={p.stroke} strokeWidth="1.2" />
            <path d="M26.8 25.5h2.4" stroke={p.stroke} strokeWidth="1.2" />
            <circle cx="24" cy="25.5" r="1" fill={p.stroke} />
            <circle cx="32" cy="25.5" r="1" fill={p.stroke} />
            <path d="M24.8 30.8c1.8 1.5 4.6 1.5 6.4 0" fill="none" stroke={p.stroke} strokeWidth="1.25" strokeLinecap="round" />
          </>
        )}
        {role === 'ayah' && (
          <>
            <path d="M11 52c0-10.5 7.5-15.5 17-15.5S45 41.5 45 52" fill={p.outfit} stroke={p.stroke} strokeWidth="1.5" />
            <path d="M22.5 36.8l5.5 6 5.5-6" fill={p.bg} stroke={p.stroke} strokeWidth="1.2" strokeLinejoin="round" />
            <rect x="25.2" y="33.5" width="5.6" height="4.5" rx="1.5" fill={p.skin} />
            <circle cx="28" cy="24" r="10.2" fill={p.skin} stroke={p.stroke} strokeWidth="1.5" />
            <path d="M17.8 23.5c-1-6.5 3.8-12 11.2-11.5 6.2.4 10.2 4.8 9.2 11.5-1.5-3.2-4.2-5.2-8.2-5.8-4.5-.6-9 .8-12.2 5.8z" fill={p.hair} stroke={p.stroke} strokeWidth="1.3" />
            <circle cx="24.2" cy="24.8" r="1.15" fill={p.stroke} />
            <circle cx="31.8" cy="24.8" r="1.15" fill={p.stroke} />
            <path d="M22.5 22.3c1.2-.8 2.5-.8 3.5-.2M30 22.1c1-.6 2.3-.6 3.5.2" fill="none" stroke={p.stroke} strokeWidth="1.2" strokeLinecap="round" />
            <path d="M25 29.5c1.8 1.4 4.2 1.4 6 0" fill="none" stroke={p.stroke} strokeWidth="1.3" strokeLinecap="round" />
          </>
        )}
        {role === 'ibu' && (
          <>
            <path d="M16 24c0-7.5 5-12 12-12s12 4.5 12 12v13c0 2.5-1.8 4-4 4H20c-2.2 0-4-1.5-4-4V24z" fill={p.hair} stroke={p.stroke} strokeWidth="1.4" />
            <path d="M12 52c0-10 7.2-15 16-15s16 5 16 15" fill={p.outfit} stroke={p.stroke} strokeWidth="1.5" />
            <path d="M22 37.5c2 3 10 3 12 0" fill={p.bg} stroke={p.stroke} strokeWidth="1.2" />
            <circle cx="28" cy="24.5" r="9.8" fill={p.skin} stroke={p.stroke} strokeWidth="1.5" />
            <path d="M18.3 22.8c2.2-5 10.5-6.2 19.4-1.2-.8-5.5-5.5-8.6-10-8.4-5.2.2-8.8 3.8-9.4 9.6z" fill={p.hair} stroke={p.stroke} strokeWidth="1.2" />
            <circle cx="24.3" cy="25" r="1.15" fill={p.stroke} />
            <circle cx="31.7" cy="25" r="1.15" fill={p.stroke} />
            <path d="M24.8 29.7c1.8 1.5 4.6 1.5 6.4 0" fill="none" stroke={p.stroke} strokeWidth="1.3" strokeLinecap="round" />
            <circle cx="17.8" cy="27.2" r="1.3" fill={p.accent} />
            <circle cx="38.2" cy="27.2" r="1.3" fill={p.accent} />
          </>
        )}
        {role === 'remaja_putra' && (
          <>
            <path d="M13 52c0-9.5 6.8-14 15-14s15 4.5 15 14" fill={p.outfit} stroke={p.stroke} strokeWidth="1.5" />
            <path d="M23.5 38.2c2.5 2.5 6.5 2.5 9 0" fill="none" stroke={p.bg} strokeWidth="2" strokeLinecap="round" />
            <circle cx="28" cy="25" r="9.8" fill={p.skin} stroke={p.stroke} strokeWidth="1.5" />
            <path d="M18 24c-1-6 3.5-11.5 10-11.5 5.2 0 9.6 3.2 10.2 8.2-1.8-1.5-3.2-2-4.8-1.5-1.6-2.2-4-3.2-6.4-2.5-2.5-1.2-5-.6-6.2 1.8-1 1-2.2 2.5-2.8 5.5z" fill={p.hair} stroke={p.stroke} strokeWidth="1.3" strokeLinejoin="round" />
            <circle cx="24.5" cy="25.5" r="1.15" fill={p.stroke} />
            <circle cx="31.5" cy="25.5" r="1.15" fill={p.stroke} />
            <path d="M24.6 29.8c1.9 1.6 4.9 1.6 6.8 0" fill="none" stroke={p.stroke} strokeWidth="1.3" strokeLinecap="round" />
          </>
        )}
        {role === 'remaja_putri' && (
          <>
            <path d="M35 18c4.5 1.5 6.8 6.5 5.2 12.8-.6 2.5-2.2 4.2-3.8 4.2 1-4.5.4-10.5-1.4-17z" fill={p.hair} stroke={p.stroke} strokeWidth="1.3" strokeLinejoin="round" />
            <path d="M13.5 52c0-9.5 6.5-14 14.5-14s14.5 4.5 14.5 14" fill={p.outfit} stroke={p.stroke} strokeWidth="1.5" />
            <path d="M23.5 38c2 2.5 7 2.5 9 0" fill={p.bg} stroke={p.stroke} strokeWidth="1.2" />
            <circle cx="28" cy="25" r="9.6" fill={p.skin} stroke={p.stroke} strokeWidth="1.5" />
            <path d="M18.4 23.5c.8-6 5.2-10 10.6-10 4.5 0 8.2 3 8.8 8.2-3.2-2.6-6.5-3.4-9.8-2.8-3.6.6-6.6 2.1-9.6 4.6z" fill={p.hair} stroke={p.stroke} strokeWidth="1.3" />
            <circle cx="35.6" cy="18.2" r="2.1" fill={p.accent} stroke={p.stroke} strokeWidth="1" />
            <circle cx="24.5" cy="25.6" r="1.15" fill={p.stroke} />
            <circle cx="31.5" cy="25.6" r="1.15" fill={p.stroke} />
            <path d="M24.8 29.8c1.8 1.6 4.6 1.6 6.4 0" fill="none" stroke={p.stroke} strokeWidth="1.3" strokeLinecap="round" />
          </>
        )}
        {role === 'bayi' && (
          <>
            <path d="M16 52c0-9 5.2-14.5 12-14.5S40 43 40 52" fill={p.outfit} stroke={p.stroke} strokeWidth="1.5" />
            <path d="M20 42c4 3 12 3 16 0" fill="none" stroke={p.accent} strokeWidth="1.6" strokeLinecap="round" />
            <circle cx="28" cy="27.5" r="10.8" fill={p.skin} stroke={p.stroke} strokeWidth="1.5" />
            <path d="M27.5 16.8c-1-3 2.5-4.5 4.2-2.4 1.2 1.5-.8 3.2-2 2.4" fill="none" stroke={p.hair} strokeWidth="1.8" strokeLinecap="round" />
            <circle cx="24" cy="27.8" r="1.3" fill={p.stroke} />
            <circle cx="32" cy="27.8" r="1.3" fill={p.stroke} />
            <circle cx="21.5" cy="30.2" r="1.6" fill="#E39D8E" opacity="0.5" />
            <circle cx="34.5" cy="30.2" r="1.6" fill="#E39D8E" opacity="0.5" />
            <path d="M25 32.2c1.8 1.6 4.2 1.6 6 0" fill="none" stroke={p.stroke} strokeWidth="1.3" strokeLinecap="round" />
          </>
        )}
      </g>
    </svg>
  );
}

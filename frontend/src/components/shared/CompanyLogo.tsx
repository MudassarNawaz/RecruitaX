// src/components/shared/CompanyLogo.tsx
const COLORS = ['#1B4FD8','#00D4FF','#818CF8','#10B981','#F59E0B'];

interface CompanyLogoProps { name: string; size?: number; }

export const CompanyLogo = ({ name, size = 40 }: CompanyLogoProps) => {
  const initials = name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2);
  const color = COLORS[name.charCodeAt(0) % COLORS.length];

  return (
    <div style={{
      width: size, height: size, borderRadius: 10,
      background: `${color}20`, border: `1px solid ${color}30`,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      fontFamily: '"Sora", sans-serif',
      fontSize: size * 0.32, fontWeight: 700,
      color, flexShrink: 0,
    }}>
      {initials}
    </div>
  );
};

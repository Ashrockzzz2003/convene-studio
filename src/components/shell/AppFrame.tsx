import type { ReactNode } from 'react'
import { createContext, useContext } from 'react'
import { useRouterState, useNavigate } from '@tanstack/react-router'
import { AppShell } from '@astryxdesign/core/AppShell'
import { SideNav, SideNavHeading, SideNavItem } from '@astryxdesign/core/SideNav'
import { MobileNav } from '@astryxdesign/core/MobileNav'
import { LayoutGrid, Car, BedDouble, IndianRupee, Megaphone } from 'lucide-react'

type AppFrameProps = {
  children: ReactNode
  withTabBar?: boolean
}

const ShellNavContext = createContext(false)

export function useHasMobileNav() {
  return useContext(ShellNavContext)
}

const tabs = [
  { to: '/hub', label: 'Hub', icon: LayoutGrid },
  { to: '/transport', label: 'Transport', icon: Car },
  { to: '/stay', label: 'Stay', icon: BedDouble },
  { to: '/finance', label: 'Finance', icon: IndianRupee },
  { to: '/pr', label: 'PR', icon: Megaphone },
] as const

function BrandMark() {
  return (
    <span
      style={{
        width: 28,
        height: 28,
        borderRadius: 8,
        background: 'linear-gradient(145deg, #1A73E8, #1557B0)',
        color: '#fff',
        display: 'grid',
        placeItems: 'center',
        fontWeight: 700,
        fontSize: 14,
      }}
    >
      C
    </span>
  )
}

function NavItems() {
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const navigate = useNavigate()

  return (
    <>
      {tabs.map((tab) => {
        const selected = pathname === tab.to || pathname.startsWith(`${tab.to}/`)
        return (
          <SideNavItem
            key={tab.to}
            label={tab.label}
            icon={tab.icon}
            isSelected={selected}
            onClick={() => void navigate({ to: tab.to })}
          />
        )
      })}
    </>
  )
}

function AppSideNav() {
  return (
    <SideNav
      header={
        <SideNavHeading
          heading="Convene"
          icon={<BrandMark />}
          headingHref="/hub"
          subheading="Conference ops"
        />
      }
    >
      <NavItems />
    </SideNav>
  )
}

/**
 * Responsive contract (Astryx layout docs):
 *   > 768px   SideNav visible
 *   <= 768px  SideNav collapses into MobileNav drawer
 */
export function AppFrame({ children, withTabBar = false }: AppFrameProps) {
  if (!withTabBar) {
    return (
      <ShellNavContext.Provider value={false}>
        <AppShell height="fill" variant="wash" contentPadding={4}>
          {children}
        </AppShell>
      </ShellNavContext.Provider>
    )
  }

  return (
    <ShellNavContext.Provider value={true}>
      <AppShell
        height="fill"
        variant="elevated"
        contentPadding={4}
        sideNav={<AppSideNav />}
        mobileNav={
          <MobileNav
            header={
              <SideNavHeading heading="Convene" icon={<BrandMark />} subheading="Conference ops" />
            }
          >
            <NavItems />
          </MobileNav>
        }
      >
        {children}
      </AppShell>
    </ShellNavContext.Provider>
  )
}

import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ThemeProvider } from '../../context/ThemeContext';
import { AuthProvider } from '../../context/AuthContext';
import LandingPage from '../../pages/LandingPage';

// Wrap with required providers
const renderWithProviders = (ui) => {
    return render(
        <MemoryRouter>
            <ThemeProvider>
                <AuthProvider>{ui}</AuthProvider>
            </ThemeProvider>
        </MemoryRouter>
    );
};

describe('LandingPage', () => {
    it('renders without crashing', () => {
        renderWithProviders(<LandingPage />);
        // Multiple elements may contain "QuickMeet" (logo, etc.)
        expect(screen.getAllByText(/QuickMeet/i).length).toBeGreaterThan(0);
    });

    it('shows "Join as Guest" section', () => {
        renderWithProviders(<LandingPage />);
        expect(screen.getByText('Join as Guest')).toBeDefined();
    });

    it('shows the guest name input', () => {
        renderWithProviders(<LandingPage />);
        expect(screen.getByPlaceholderText('Enter your name')).toBeDefined();
    });

    it('shows "Continue as Guest" button', () => {
        renderWithProviders(<LandingPage />);
        expect(screen.getByText('Continue as Guest')).toBeDefined();
    });

    it('shows login and signup links', () => {
        renderWithProviders(<LandingPage />);
        // Multiple login/signup elements may exist (mobile + desktop nav)
        expect(screen.getAllByText('Log In').length).toBeGreaterThan(0);
        expect(screen.getAllByText(/Sign Up|Get Started/i).length).toBeGreaterThan(0);
    });

    it('shows feature cards', () => {
        renderWithProviders(<LandingPage />);
        expect(screen.getByText('HD Video Calls')).toBeDefined();
        expect(screen.getByText('Group Meetings')).toBeDefined();
        expect(screen.getByText('Secure & Private')).toBeDefined();
        expect(screen.getByText('Mobile Ready')).toBeDefined();
    });

    it('has a skip-to-content link for accessibility', () => {
        renderWithProviders(<LandingPage />);
        expect(screen.getByText('Skip to content')).toBeDefined();
    });
});

import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ThemeProvider } from '../../context/ThemeContext';
import { AuthProvider } from '../../context/AuthContext';
import LoginPage from '../../pages/LoginPage';

const renderWithProviders = (ui) => {
    return render(
        <MemoryRouter>
            <ThemeProvider>
                <AuthProvider>{ui}</AuthProvider>
            </ThemeProvider>
        </MemoryRouter>
    );
};

describe('LoginPage', () => {
    it('renders the login form', () => {
        renderWithProviders(<LoginPage />);
        expect(screen.getByText('Welcome back')).toBeDefined();
    });

    it('shows email and password inputs', () => {
        renderWithProviders(<LoginPage />);
        expect(screen.getByPlaceholderText('Enter your email')).toBeDefined();
        expect(screen.getByPlaceholderText('Enter your password')).toBeDefined();
    });

    it('has a Sign In button', () => {
        renderWithProviders(<LoginPage />);
        expect(screen.getByText('Sign In')).toBeDefined();
    });

    it('toggles password visibility', () => {
        renderWithProviders(<LoginPage />);
        const toggle = screen.getByLabelText('Show password');
        expect(toggle).toBeDefined();

        fireEvent.click(toggle);
        expect(screen.getByLabelText('Hide password')).toBeDefined();
    });

    it('shows link to signup page', () => {
        renderWithProviders(<LoginPage />);
        expect(screen.getByText('Sign up')).toBeDefined();
    });

    it('shows "Join as Guest" option', () => {
        renderWithProviders(<LoginPage />);
        expect(screen.getByText('Join as Guest')).toBeDefined();
    });
});

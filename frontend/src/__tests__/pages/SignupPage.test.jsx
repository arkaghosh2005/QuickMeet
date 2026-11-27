import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ThemeProvider } from '../../context/ThemeContext';
import { AuthProvider } from '../../context/AuthContext';
import SignupPage from '../../pages/SignupPage';

const renderWithProviders = (ui) => {
    return render(
        <MemoryRouter>
            <ThemeProvider>
                <AuthProvider>{ui}</AuthProvider>
            </ThemeProvider>
        </MemoryRouter>
    );
};

describe('SignupPage', () => {
    it('renders the signup form', () => {
        renderWithProviders(<SignupPage />);
        expect(screen.getByText('Create your account')).toBeDefined();
    });

    it('shows all required input fields', () => {
        renderWithProviders(<SignupPage />);
        expect(screen.getByPlaceholderText('Enter your full name')).toBeDefined();
        expect(screen.getByPlaceholderText('Enter your email')).toBeDefined();
        expect(screen.getByPlaceholderText('Create a password')).toBeDefined();
        expect(screen.getByPlaceholderText('Retype your password')).toBeDefined();
    });

    it('has a Create Account button', () => {
        renderWithProviders(<SignupPage />);
        expect(screen.getByText('Create Account')).toBeDefined();
    });

    it('toggles password visibility on password field', () => {
        renderWithProviders(<SignupPage />);
        const toggles = screen.getAllByLabelText('Show password');
        expect(toggles.length).toBe(2); // password + retype password

        fireEvent.click(toggles[0]);
        expect(screen.getByLabelText('Hide password')).toBeDefined();
    });

    it('shows link to login page', () => {
        renderWithProviders(<SignupPage />);
        expect(screen.getByText('Login')).toBeDefined();
    });

    it('shows "Join as Guest" option', () => {
        renderWithProviders(<SignupPage />);
        expect(screen.getByText('Join as Guest')).toBeDefined();
    });
});

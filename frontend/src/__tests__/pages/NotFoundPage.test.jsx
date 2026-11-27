import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ThemeProvider } from '../../context/ThemeContext';
import NotFoundPage from '../../pages/NotFoundPage';

const renderWithProviders = (ui) => {
    return render(
        <MemoryRouter>
            <ThemeProvider>{ui}</ThemeProvider>
        </MemoryRouter>
    );
};

describe('NotFoundPage', () => {
    it('renders the 404 heading', () => {
        renderWithProviders(<NotFoundPage />);
        expect(screen.getByText('404')).toBeDefined();
    });

    it('shows "Page Not Found" message', () => {
        renderWithProviders(<NotFoundPage />);
        expect(screen.getByText('Page Not Found')).toBeDefined();
    });

    it('shows a descriptive message', () => {
        renderWithProviders(<NotFoundPage />);
        expect(screen.getByText(/doesn't exist or has been moved/)).toBeDefined();
    });

    it('shows "Go Back" and "Home" buttons', () => {
        renderWithProviders(<NotFoundPage />);
        expect(screen.getByText('Go Back')).toBeDefined();
        expect(screen.getByText('Home')).toBeDefined();
    });

    it('renders QuickMeet branding', () => {
        renderWithProviders(<NotFoundPage />);
        expect(screen.getByText('QuickMeet')).toBeDefined();
    });
});

import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ThemeProvider } from '../../context/ThemeContext';
import { AuthProvider } from '../../context/AuthContext';
import ScheduleMeetingPage from '../../pages/ScheduleMeetingPage';

const renderWithProviders = (ui) => {
    return render(
        <MemoryRouter>
            <ThemeProvider>
                <AuthProvider>{ui}</AuthProvider>
            </ThemeProvider>
        </MemoryRouter>
    );
};

describe('ScheduleMeetingPage', () => {
    it('renders the page heading', () => {
        renderWithProviders(<ScheduleMeetingPage />);
        expect(screen.getByText('Schedule Meeting')).toBeDefined();
    });

    it('renders QuickMeet branding', () => {
        renderWithProviders(<ScheduleMeetingPage />);
        expect(screen.getByText('QuickMeet')).toBeDefined();
    });

    it('shows a "Back" button', () => {
        renderWithProviders(<ScheduleMeetingPage />);
        expect(screen.getByText('Back')).toBeDefined();
    });
});

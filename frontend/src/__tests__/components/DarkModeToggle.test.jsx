import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ThemeProvider } from '../../context/ThemeContext';
import DarkModeToggle from '../../components/DarkModeToggle';

// Helper to render with ThemeProvider
const renderWithTheme = (ui) => render(<ThemeProvider>{ui}</ThemeProvider>);

describe('DarkModeToggle', () => {
    it('renders toggle with switch role', () => {
        renderWithTheme(<DarkModeToggle />);
        expect(screen.getByRole('switch', { name: /toggle dark mode/i })).toBeInTheDocument();
    });

    it('is keyboard accessible (native button is focusable)', () => {
        renderWithTheme(<DarkModeToggle />);
        const toggle = screen.getByRole('switch', { name: /toggle dark mode/i });
        // Native <button> elements are inherently focusable — no tabIndex needed
        expect(toggle.tagName).toBe('BUTTON');
    });
});

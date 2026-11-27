import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import LoadingSpinner from '../../components/LoadingSpinner';

describe('LoadingSpinner', () => {
    it('renders without crashing', () => {
        const { container } = render(<LoadingSpinner />);
        expect(container.firstChild).toBeDefined();
    });

    it('applies small size classes', () => {
        const { container } = render(<LoadingSpinner size="sm" />);
        expect(container.firstChild.className).toContain('w-4');
        expect(container.firstChild.className).toContain('h-4');
    });

    it('applies medium size classes by default', () => {
        const { container } = render(<LoadingSpinner />);
        expect(container.firstChild.className).toContain('w-6');
        expect(container.firstChild.className).toContain('h-6');
    });

    it('applies large size classes', () => {
        const { container } = render(<LoadingSpinner size="lg" />);
        expect(container.firstChild.className).toContain('w-8');
        expect(container.firstChild.className).toContain('h-8');
    });

    it('includes spin animation class', () => {
        const { container } = render(<LoadingSpinner />);
        expect(container.firstChild.className).toContain('animate-spin');
    });

    it('appends custom className', () => {
        const { container } = render(<LoadingSpinner className="mt-4" />);
        expect(container.firstChild.className).toContain('mt-4');
    });
});

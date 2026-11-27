import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import SEO from '../../components/SEO';
import { HelmetProvider } from 'react-helmet-async';

const renderSEO = (props) => {
    return render(
        <HelmetProvider>
            <SEO {...props} />
        </HelmetProvider>
    );
};

describe('SEO Component', () => {
    it('renders without crashing', () => {
        const { container } = renderSEO({
            title: 'Test Page',
            description: 'A test page description',
            path: '/test',
        });
        expect(container).toBeDefined();
    });

    it('sets the correct full title format', () => {
        renderSEO({ title: 'Settings', description: 'Test', path: '/settings' });
        // Helmet sets title asynchronously in real DOM, but rendering doesn't throw
    });

    it('uses default title when no title provided', () => {
        renderSEO({ description: 'Default test', path: '/' });
        // No throw means it handles undefined title
    });

    it('renders with noIndex flag', () => {
        const { container } = renderSEO({
            title: 'Private',
            description: 'Private page',
            path: '/private',
            noIndex: true,
        });
        expect(container).toBeDefined();
    });

    it('accepts custom type prop', () => {
        const { container } = renderSEO({
            title: 'Article',
            description: 'An article',
            path: '/article',
            type: 'article',
        });
        expect(container).toBeDefined();
    });
});

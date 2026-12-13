import { TestBed } from '@angular/core/testing';
import { SimpleMarkdownPipe } from './markdown.pipe';

describe('SimpleMarkdownPipe', () => {
  let pipe: SimpleMarkdownPipe;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [SimpleMarkdownPipe] });
    pipe = TestBed.inject(SimpleMarkdownPipe);
  });

  it('renders headings, bold, inline code, and bullet lists', () => {
    const md = [
      '## Form Options',
      '- **Vendor**: Choose an approved supplier',
      '- `Net 30`: Standard payment term',
    ].join('\n');

    const result = String(pipe.transform(md));
    expect(result).toContain('<h4>Form Options</h4>');
    expect(result).toContain('<ul>');
    expect(result).toContain('<li><strong>Vendor</strong>: Choose an approved supplier</li>');
    expect(result).toContain('<li><code>Net 30</code>: Standard payment term</li>');
  });

  it('renders GitHub-style task list checkboxes', () => {
    const md = '- [ ] Unchecked item\n- [x] Checked item';
    const result = String(pipe.transform(md));
    expect(result).toContain('<ul class="vd-task-list">');
    expect(result).toContain('<input type="checkbox" disabled /> <span>Unchecked item</span>');
    expect(result).toContain('<input type="checkbox" disabled checked /> <span>Checked item</span>');
  });

  it('renders numbered lists and italic text', () => {
    const md = '1. First *important* step\n2. Second step';
    const result = String(pipe.transform(md));
    expect(result).toContain('<ol>');
    expect(result).toContain('<li>First <em>important</em> step</li>');
    expect(result).toContain('<li>Second step</li>');
  });

  it('escapes raw HTML to prevent XSS', () => {
    const result = String(pipe.transform('<script>alert(1)</script> **safe**'));
    expect(result).not.toContain('<script>');
    expect(result).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(result).toContain('<strong>safe</strong>');
  });
});

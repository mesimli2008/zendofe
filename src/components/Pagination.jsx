import './pagination.css';

export default function Pagination({
  totalItems,
  itemsPerPage = 10,
  currentPage,
  onPageChange,
  itemLabel = 'items',
}) {
  const totalPages = Math.ceil(totalItems / itemsPerPage);
  if (totalPages === 0) return null;

  const firstItem = ((currentPage - 1) * itemsPerPage) + 1;
  const lastItem = Math.min(currentPage * itemsPerPage, totalItems);

  return (
    <nav className="pagination" aria-label={`${itemLabel} pagination`}>
      <p className="pagination-summary">
        Showing {firstItem}-{lastItem} of {totalItems} {itemLabel}
      </p>
      <div className="pagination-controls">
        <button
          type="button"
          aria-label="Previous page"
          disabled={currentPage === 1}
          onClick={() => onPageChange(currentPage - 1)}
        >
          &lt;
        </button>
        <div className="pagination-pages">
          {Array.from({ length: totalPages }, (_, index) => index + 1).map((page) => (
            <button
              type="button"
              key={page}
              aria-label={`Page ${page}`}
              aria-current={currentPage === page ? 'page' : undefined}
              className={currentPage === page ? 'active' : ''}
              onClick={() => onPageChange(page)}
            >
              {page}
            </button>
          ))}
        </div>
        <button
          type="button"
          aria-label="Next page"
          disabled={currentPage === totalPages}
          onClick={() => onPageChange(currentPage + 1)}
        >
          &gt;
        </button>
      </div>
    </nav>
  );
}

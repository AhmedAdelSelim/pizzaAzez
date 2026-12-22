import Spinner from './Spinner';

/** The one spinner a page shows while its data is on the way. */
export default function PageLoading({ className = 'py-20' }) {
    return (
        <div data-testid="page-loading" className={`grid flex-1 place-items-center text-primary ${className}`}>
            <Spinner size={36} />
        </div>
    );
}

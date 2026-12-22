import PizzaLoader from './PizzaLoader';

/** The one loading indicator a page shows while its data is on the way. */
export default function PageLoading({ className = 'py-20' }) {
    return (
        <div data-testid="page-loading" className={`grid flex-1 place-items-center ${className}`}>
            <PizzaLoader />
        </div>
    );
}

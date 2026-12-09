Documentor will generate a application.html which on surfacelevel tries to mimic the actual application where it'll have same screens, navigations, forms, popups, tables etc without actual applications underlaying logic.show what is the next step user should be doing etc.
> NOTE: here we need to comeup with a way to track what user is interacting in the application.html application probably having some identifiers in the click actions which this application can consume and show what is the next step user should be doing etc.

This application should load that html in an interactive screen and then have an intruction layer on top of that 
so that we can reuse same application.html for multiple use cases

Example use case:
say a purchase flow in an ERP application.
new user don't know how to create a purchase order 
Highlight Inventory Management in main menu in step one (this step dosen't need any explanation)
Once user clicks the Inventory Management application.html will automatically open next sub menu
Now highlight Purchase Order.
Once user clicks on that application.html will open the purchase order screen with purchase order form.
Let user fill the form if user misses any field and tries to save application.html may have inbuilt validation or maynot 
Our Instruction layer should add instructions that you missed adding these details (I don't know how application.html will pass that detail to our application yet)
it should show consequenses of missing those fields etc.

I'm expecting this application to be compatible enough for many application popup handling click actions form fields validating (it can be at application.html level and even instruction level) etc.

I'm expecting something like this to be built in Angular as I have work experience with this tech stack.

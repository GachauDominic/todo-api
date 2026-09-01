// Api level
import { Request, Response } from "express";
import { CreateUserService, getAllUsers, getUserByEmailService, getUserByIdService, updateUserByIdService, userLoginService, verifyUserService, } from "./auth.service";
import bcrypt from "bcryptjs";
import { TodoTable } from "../Drizzle/schema";
import  jwt from "jsonwebtoken";
import "dotenv/config"
import { sendMail } from "../Mailer/mailer";

//from this end we have to create functions that will talk with the service

//create user controller
export const createUserController = async(req: Request, res:Response)=>{
  //try and catch should not be used on the services side
  try {
    const user = req.body
    const password = user.password;
    const hashedPassword = await bcrypt.hashSync(password, 10)
    user.password = hashedPassword;

    // generate a 6 digit verification code
    const verificationCode = Math.floor(100000 + Math.random() * 900000).toString()
    user.verificationCode = verificationCode;
    user.isVerified = false;


    const createUser = await CreateUserService(user)
    if (!createUser) {
      return res.status(400).json({message: "User not created !"})
    }
    try {
      await sendMail(
        user.email,
        "verify your account",
        `Hello ${user.lastName}, your verification code is: ${verificationCode}`,
        `<div>
        <h2>Hello ${user.lastName} </h2>  
        <p>Your verificaton code is: <strong> ${verificationCode} </strong> </p>
        <p> Enter this code to verify your account </p>
        </div>`

      )
    } catch (emailError) {
      console.error("Failed to send registration email:", emailError)
    }

    return res.status(201).json({message: "User created and verification sent to your email"})

  } catch (error: any) {
    return res.status(500).json({error: error.message})
  }
}

//get all users
export const getAllUsersController = async (req: Request, res: Response) => {
  try {
    const users = await getAllUsers()
    if(!users || users.length === 0){
      return res.status(404).json({message: `No users found!`}) 
    }
    return res.status(200).json({data: users})
  } catch (error: any) {
    return res.status(500).json({error: error.message})
  }
}

//get a user by their Id
export const getUserByIdController = async (req: Request, res:Response) => {
  try {
      const id = parseInt(req.params.id as string)
      if ( isNaN(id) ) {
         return res.status(400).json({message: `Invalid ID!`})
      }
  
      const user = await getUserByIdService(id)
      if (!user) {
        return res.status(404).json({message: "No User Found!"})
      }
      return res.status(200).json({data: user})
    } catch (error: any) {
      return res.status(500).json({error: error.message})
    }
  }

  // Update a user by their Id
  export const updateUserByIdController = async(req: Request, res:Response) => {
    try {
      const id = parseInt(req.params.id as string)
      if ( isNaN(id) ) {
         return res.status(400).json({message: `Invalid ID!`})
      }
  
      const user = req.body;
  
      //convert dueDate to a Date Object if provided
      // if(user.role) {
      //   user.role = new (user.role)
      // }
  
      //check if the user is existing
      const ifExistingUser = await updateUserByIdService(id, user)
      if (!ifExistingUser) {
        return res.status(404).json({message: "User not found!"})
      }
  
      const updatedUser
       = await updateUserByIdService(id, user)
      if (!updatedUser) {
        return res.status(400).json({message: "User not updated!"})
      }
      return res.status(200).json({message: `User updated successfully`, data: user})
      
    } catch (error: any) {
      return res.status(500).json({error: error.message})
    }
  }

  //verify a user
  export const verifyUserController = async (req: Request, res: Response) => {
    const {email, code} = req.body
    try {
      const user = await getUserByEmailService(email)
      if (!user) {
        return res.status(404).json({message: "User not found!"})
      }
      if (user.verificationCode === code) {
          await verifyUserService(email)

            //send verification email to user
          try {
          await sendMail(
            user.email,
            "Account verified successfully",
            `Hello ${user.lastName}, Your account was verified successfuly. You can now login and use the features`,
            `<div>
              <h2>Hello ${user.lastName} </h2>  
            <p>Your account has been <strong> successfully verified </strong> </p>
            <p> Enjoy the services. </p>
            </div>`
          )
        } catch (error) {
          console.error("Failed to send the verification: ", error)
        }
        return res.status(200).json({message: "User verified successfully!"})
      } else {
        return res.status(400).json({message: " Invalid verification code!"})
      }
    } catch (error: any) {
      return res.status(500).json({error: error.message})
    }

  }


//login a user controller
export const loginUserController = async (req: Request, res: Response) => {
  try {
   const user = req.body; 

   // check if user already exists
   const userExisting = await userLoginService(user)
   if (!userExisting) {
    return res.status(404).json({message: "The user does not exist"})
   }

   //verify the password with the hash 
   const userMatch = await bcrypt.compareSync(user.password, userExisting.password)
   if (!userMatch) {
    return res.status(401).json({message: "Invalid credentials"})
   };
   
   //create a payload
   const payload = {
    "sub": userExisting.id,
    "user-id": userExisting.id,
    "fist-name": userExisting.firstName,
    "last-name": userExisting.lastName,
    "role": userExisting.role,
    "exp": Math.floor(Date.now() / 1000) + 60*60*24 //token expires in 1 day i.e 60sec*60min-per-hour*24hr
   }

   //generate a JWT (json web token) 
   const secret = process.env.JWT_SECRET as string
   if (!secret) {
    throw new Error("JWT_SECRET is not defined in the environment variable");
   }
   const token = jwt.sign(payload, secret);

   //return the token with the user info
   return res.status(200).json({
    messsage: "The login was successfull",
    token,
    user: {
      "user_id": userExisting.id,
      "first_name": userExisting.firstName,
      "last_name": userExisting.lastName,
      "email": userExisting.email,
      "role": userExisting.role
     }
   })

  } catch (error: any) {
    return res.status(500).json({error: error.message})
    
  }
}

